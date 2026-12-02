package invoicing

import (
	"example.com/billing/internal/invoice"
	"example.com/billing/internal/postgres"
	"example.com/billing/internal/stripe"
)

func Issue(customer string, amount int) invoice.Invoice {
	inv := invoice.New(customer, amount)
	stripe.Charge(inv.Total)
	postgres.Save(inv)
	return inv
}
