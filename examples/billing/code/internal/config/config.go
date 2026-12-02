package config

import "example.com/billing/internal/invoice"

const (
	APIKey      = "test"
	DatabaseURL = "postgres://localhost/billing"
)

var DefaultCurrency invoice.Currency = "AUD"
