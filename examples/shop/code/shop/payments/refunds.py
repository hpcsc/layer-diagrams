from shop.payments.gateway import charge


def refund(amount):
    return charge(-amount)
