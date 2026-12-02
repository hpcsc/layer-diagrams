package stripe

import "example.com/billing/internal/config"

func Charge(amount int) map[string]any {
	return map[string]any{"key": config.APIKey, "amount": amount}
}
