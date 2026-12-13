"""The kinds of listing: an operation (rent or sale) and a property type (apartment or house)."""
from dataclasses import dataclass

from sqlalchemy import Connection, text

# How the portal's addresses say each word of a kind.
PORTAL_WORDS = {'rent': 'arriendo', 'sale': 'venta', 'apartment': 'departamento', 'house': 'casa'}


@dataclass(frozen=True)
class Kind:
    operation: str      # 'rent' | 'sale'
    property_type: str  # 'apartment' | 'house'

    @property
    def slug(self) -> str:
        """The kind as one word, the way a command names it: 'rent-apartment'."""
        return f'{self.operation}-{self.property_type}'

    @property
    def api_url(self) -> str:
        """The address of the search of this kind."""
        return (
            'https://www.portalinmobiliario.com/api/'
            f'{PORTAL_WORDS[self.operation]}/{PORTAL_WORDS[self.property_type]}/'
        )

    @property
    def furnished_search(self) -> bool:
        """Whether the kind has a furnished search: the portal's filter holds for rents only."""
        return self.operation == 'rent'


# In the order of a run.
KINDS = (
    Kind('rent', 'apartment'), Kind('rent', 'house'), Kind('sale', 'house'),
    Kind('sale', 'apartment'),
)


def parse_kinds(words: list[str]) -> list[Kind]:
    """The kinds a command names, each once and in the order of a run.

    A shell may pass `a,b` whole or split, so the words are taken apart at their commas:
    ['rent-house', 'sale-house'] and ['rent-house,sale-house'] name the same two. Raises
    ValueError, which names the four, for a word that is none of them and for no word at all.
    """
    by_slug = {kind.slug: kind for kind in KINDS}
    named = [slug.strip() for word in words for slug in word.split(',') if slug.strip()]
    unknown = [slug for slug in named if slug not in by_slug]
    if unknown or not named:
        problem = f'unknown kind {", ".join(unknown)}' if unknown else 'no kind named'
        raise ValueError(f'{problem}: the kinds are {", ".join(by_slug)}')
    return [kind for kind in KINDS if kind.slug in named]


def loaded_kinds(conn: Connection) -> list[Kind]:
    """The kinds that have been searched (the rows of listing_kinds), in the order of a run."""
    # Plain SQL: this module imports nothing of the package, so every other module can use it.
    rows = conn.execute(text('select operation, property_type from listing_kinds'))
    loaded = {tuple(row) for row in rows}
    return [kind for kind in KINDS if (kind.operation, kind.property_type) in loaded]
