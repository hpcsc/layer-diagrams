import argparse

from shop.orders.service import place_order


def main():
    parser = argparse.ArgumentParser(prog="shop")
    parser.add_argument("item")
    print(place_order(parser.parse_args().item))
