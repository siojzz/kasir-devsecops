#!/usr/bin/env bash
set -euo pipefail

source_dir="${1:?Pass a source directory}"
phase="${2:?Pass prepare or compile}"
version=13.1.11
commit=c1fbf5b69ab389bbad81fce26e45945f67050bbc

mkdir -p "$source_dir"
cd "$source_dir"

case "$phase" in
    prepare)
        git init .
        git fetch --depth=1 https://github.com/grafana/grafana.git "$commit"
        git checkout --detach FETCH_HEAD
        test "$(git rev-parse HEAD)" = "$commit"

        core=github.com/grafana/grafana/pkg/tsdb/tempo
        sed -i "\|\"$core\"|d" pkg/server/wire_gen.go pkg/server/wire.go \
            pkg/services/pluginsintegration/coreplugin/coreplugins.go
        sed -i \
            -e '/tempoService := tempo[.]ProvideService/d' \
            -e '/^[[:space:]]*tempo[.]ProvideService,$/d' \
            -e 's/, tempoService,/,/g' \
            -e 's/tempo[.]ProvideService, //g' pkg/server/wire_gen.go pkg/server/wire.go
        sed -i \
            -e 's/, t \*tempo[.]Service,/,/g' \
            -e '/Tempo: .*asBackendPlugin(t),/d' \
            -e '/^[[:space:]]*case Tempo:/{N;d;}' pkg/services/pluginsintegration/coreplugin/coreplugins.go
        gofmt -w pkg/server/wire_gen.go pkg/server/wire.go \
            pkg/services/pluginsintegration/coreplugin/coreplugins.go

        go mod edit -require=golang.org/x/net@v0.64.0 -require=golang.org/x/crypto@v0.60.0 \
            -require=github.com/openfga/openfga@v1.23.0
        for package in api apimachinery apiserver apiextensions-apiserver client-go; do
            go work edit "-replace=k8s.io/$package=k8s.io/$package@v0.36.2"
        done
        ;;
    compile)
        test "$(git rev-parse HEAD)" = "$commit"
        packages="$(mktemp)"
        trap 'rm -f -- "$packages"' EXIT
        for attempt in 1 2 3; do
            if go list -deps -f '{{with .Module}}{{.Path}}{{end}}' -tags oss ./pkg/cmd/grafana > "$packages"; then
                break
            fi
            test "$attempt" -lt 3
            sleep 5
        done
        if grep -Fx 'github.com/grafana/tempo' "$packages"; then
            exit 1
        fi
        make build-go GO_BUILD_TAGS=oss WIRE_TAGS=oss BUILD_VERSION="$version" BUILD_COMMIT="$commit"
        build_info="$(go version -m ./bin/grafana)"
        grep -F 'go1.27.5' <<< "$build_info"
        grep -F 'github.com/openfga/openfga' <<< "$build_info" | grep -F 'v1.23.0'
        grep -F 'golang.org/x/net' <<< "$build_info" | grep -F 'v0.64.0'
        grep -F 'golang.org/x/crypto' <<< "$build_info" | grep -F 'v0.60.0'
        ;;
    *)
        exit 2
        ;;
esac
