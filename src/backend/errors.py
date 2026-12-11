"""Exceptions shared between modules."""


class InvalidInput(ValueError):
    """The claim cannot be processed (error state `invalid_input`)."""


class CitationInvalid(ValueError):
    """A decision cites evidence or a clause that does not exist (`citation_invalid`)."""
