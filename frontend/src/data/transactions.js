
export const transactions = [
  {
    id: 1,
    code: "TRX-001",
    date: "2026-10-23",
    cashierId: 2,
    cashier: "Kasir A",
    items: [
      { name: "Americano", quantity: 2, price: 18000 },
      { name: "Croissant", quantity: 1, price: 15000 },
    ],
    payment: 60000,
  },
  {
    id: 2,
    code: "TRX-002",
    date: "2026-10-24",
    cashierId: 3,
    cashier: "Kasir B",
    items: [
      { name: "Nasi Goreng", quantity: 1, price: 28000 },
      { name: "Matcha Latte", quantity: 1, price: 25000 },
    ],
    payment: 100000,
  },
  {
    id: 3,
    code: "TRX-003",
    date: "2026-10-25",
    cashierId: 2,
    cashier: "Kasir A",
    items: [
      { name: "Kopi Susu", quantity: 2, price: 22000 },
      { name: "French Fries", quantity: 1, price: 15000 },
    ],
    payment: 100000,
  },
];

export function getTransactionTotal(transaction) {
  return transaction.items.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
}
