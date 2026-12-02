from shop.settings import DATABASE_URL

ROWS = []


def save(row):
    ROWS.append((DATABASE_URL, row))


def migrate():
    from shop.orders.order import Order

    return list(Order.__dataclass_fields__)
