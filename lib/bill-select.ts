/** Booking fields that make up its bill (see billOf). */
export const BILL_PARTS = {
  totalPrice: true,
  discount: true,
  paymentStatus: true,
  paidAmount: true,
  paymentMethod: true,
  items: { select: { itemId: true, name: true, price: true, quantity: true }, orderBy: { createdAt: "asc" } },
  payments: { select: { id: true, amount: true, method: true, createdAt: true }, orderBy: { createdAt: "asc" } },
} as const;

export const BILL_SELECT = { id: true, status: true, paidAt: true, paymentNote: true, ...BILL_PARTS } as const;
