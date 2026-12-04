from decimal import ROUND_HALF_UP, Decimal

PAISE_PER_RUPEE = Decimal("100")
TWO_PLACES = Decimal("0.01")


def rupees_to_paise(amount: Decimal | int | str) -> int:
    """Convert an exact INR amount (Decimal/int/str) to integer paise without float math."""
    if isinstance(amount, float):
        raise TypeError("Floating-point values are not permitted for monetary conversions.")
    decimal_amount = amount if isinstance(amount, Decimal) else Decimal(str(amount))
    quantized = decimal_amount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    return int(quantized * PAISE_PER_RUPEE)


def paise_to_rupees(paise: int) -> Decimal:
    """Convert integer paise to an exact Decimal INR representation."""
    return (Decimal(paise) / PAISE_PER_RUPEE).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def format_inr(paise: int) -> str:
    """Format integer paise as an INR string (e.g. 'INR 1,500.00')."""
    rupees = paise_to_rupees(paise)
    return f"INR {rupees:,.2f}"
