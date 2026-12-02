from shop import db

from ..payments import gateway
from .order import Order


def place_order(item):
    order = Order(item=item, total=10)
    gateway.charge(order.total)
    db.save(order)
    return order


def cancel_order(order):
    from shop.payments.refunds import refund

    refund(order.total)
