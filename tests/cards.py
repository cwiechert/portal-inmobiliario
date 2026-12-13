"""Cards of the portal's search as its API sends them, for the tests that need some."""

COVER = '884330-MLC119564294180_112026'


def a_card(
    listing_id: str = 'MLC1',
    *texts: str,
    title: str = 'Depto 3d &#43; servicio',
    price: float = 45.5,
    currency: str = 'CLF',
    lat: str = '-33.40123456789',
    lon: str = '-70.56789012345',
    cover: str | None = COVER,
) -> dict:
    """The card of a listing; `texts` are its attributes."""
    return {
        'unique_id': f'card-{listing_id}',
        'metadata': {
            'id': listing_id, 'url': f'portalinmobiliario.com/{listing_id}-departamento-_JM',
            'latitude': lat, 'longitude': lon,
        },
        'pictures': {'pictures': [{'id': cover}, {'id': '1-MLC2_3'}] if cover else []},
        'components': [
            {'type': 'title', 'title': {'text': title}},
            {'type': 'price', 'price': {'current_price': {'value': price, 'currency': currency}}},
            {'type': 'attributes_list', 'attributes_list': {
                'texts': list(texts or ('3 dormitorios', '2 baños', '1.070,5 m² útiles'))}},
        ],
    }
