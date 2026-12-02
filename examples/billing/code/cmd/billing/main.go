package main

import (
	"fmt"
	"os"

	"example.com/billing/internal/invoicing"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Println("usage: billing <customer>")
		os.Exit(2)
	}
	fmt.Println(invoicing.Issue(os.Args[1], 100))
}
