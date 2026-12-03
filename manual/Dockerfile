# Typesetting tools for the manual (manual/build.sh): Pandoc reads the Markdown,
# Typst sets it, EB Garamond comes from Debian with its full set of features.
FROM python:3.13-slim-trixie
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends fonts-ebgaramond && rm -rf /var/lib/apt/lists/*
RUN pip install -q --no-cache-dir --root-user-action=ignore --disable-pip-version-check \
    typst==0.15.2 pypandoc_binary==1.17 "fonttools[woff]==4.60.1" pymupdf==1.26.5
