
const express = require('express')
const { validateLogin } = require('./authValidation')

const router = express.Router()

router.post('/login', (req, res) => {
  const errors = validateLogin(req.body)

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      message: 'Input tidak valid',
      errors
    })
  }

  return res.status(501).json({
    message: 'Login belum diimplementasikan'
  })
})

module.exports = router
