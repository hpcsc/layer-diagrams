from shop.settings import API_KEY


def charge(amount):
    return {"key": API_KEY, "amount": amount}
