package invoice

type Currency string

type Invoice struct {
	Customer string
	Total    int
	Currency Currency
}

func New(customer string, total int) Invoice {
	return Invoice{Customer: customer, Total: total, Currency: "AUD"}
}
