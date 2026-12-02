package postgres

import (
	"example.com/billing/internal/config"
	"example.com/billing/internal/invoice"
)

var rows []invoice.Invoice

func Save(inv invoice.Invoice) {
	if config.DatabaseURL != "" {
		rows = append(rows, inv)
	}
}
