# C++ Draft to Index

A tool to parse and index C++ standard draft documents.

## Overview

This project aims to extract structured information from C++ Committee draft papers and generate searchable indices. It includes:

- **Synopsis extraction** - Extract source codes from LaTeX-written C++ drafts
- **C++ Preprocessor** - Handles C++ preprocessing directives
- **C++ Lexer** - Tokenizes C++ source code
- **C++ Parser** - Parses C++ syntax 

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) >= 26
- [pnpm](https://pnpm.io)

### Installation

```bash
# Install dependencies
pnpm install
```

### Running

```bash
# Fetch the latest C++ Standard draft source
git submodule update --remote --init
# Build/run the main script
pnpm extract
```

## Browsing the index

Run `pnpm dev` after extraction, or `pnpm build` followed by `pnpm start` for a production preview.
Search by name or enter a qualified name such as `std::vector::value_type` to include class members.

Run `pnpm cppreference` once to enable cppreference links in the detail
header for mapped top-level symbols. Refresh the browser after updating the
map. Production builds regenerate the map from the local snapshot when
available and work offline without it.

The JSON uses `⟨name⟩` for exposition-only names and placeholders.
For example, `⟨some-name⟩` retains the draft's spelling and `int⟨N⟩_t` marks only the placeholder.
The browser shows the marked text in italics without the brackets. Search accepts either spelling. Regenerate older indexes with `pnpm extract`
because the spelling also affects symbol IDs and bookmarks.

Links in declarations and type information open the corresponding indexed symbol.
Lookup uses the enclosing classes and namespaces, including inline namespaces,
namespace aliases, and simple type aliases. Template arguments are linked separately.
The browser can match explicit specializations by spelling. It does not instantiate
templates or perform overload resolution, so ambiguous references remain plain text.

## cppreference audit

Each exported symbol has an `id`. The web app uses it as the path after
`#/symbols/`, with each slash-separated segment URL-encoded. IDs include
the namespace and signature. Nested members include their enclosing IDs.
Declarations repeated across headers share an ID. Regenerate older JSON files
with `pnpm extract` before serving them.

Run `pnpm cppreference` to refresh the draft, query the English cppreference
MediaWiki API and write the following outputs. This is separate from the
regular build, which clears `dist/` and requires no cppreference credentials.

- `dist/cppreference-pages.json` lists non-redirect pages under `cpp/` and
  their plain-text display titles. An empty title means no display title was set.
- `dist/link-map.json` maps named top-level draft IDs directly to canonical
  wiki paths such as `cpp/container/vector`. Prefix a path with
  `https://en.cppreference.com/w/` to open it.
- `dist/cppreference-report.md` lists names missing from both sources,
  names with a matching title but no index entry, and differences between
  the title-derived path and the path recorded in the index for the same ID.

For authenticated requests set `CPPREF_BOT_NAME` (the full
`username@botname`) and `CPPREF_BOT_PASSWORD` in a local `.env`.
With both unset the script requests public data anonymously.
Use `pnpm cppreference --cached` to rerun extraction and matching against
the last successful download in `.cppreference-cache.json`.

Matching uses qualified names and checks parameter types, template arguments
and headers to distinguish overloads. The C++ Symbol Index and its subpages
supply additional links, including macros and aliases. A unique title match
wins over a conflicting link. Ambiguous matches and missing target pages are
omitted from the map.

The report skips IDs or declarations containing `⟨…⟩`, operators, full and
partial class template specializations, and deduction guides. These filters
leave the map intact. The comparison requires a unique path from each source
and uses the recorded index path before following redirects.

## Packaging the index

Run `pnpm cppreference` or `pnpm build` to generate both JSON files. A build
without a cached cppreference snapshot produces an empty link map.

```bash
pnpm pack:index          # 0.1.YYYYMMDD using the local date
pnpm pack:index 0.2.0    # Explicit version
```

This packs the existing files into `dist/gytx-ai-slops-cxx-draft-index-<version>.tgz`
without regenerating or publishing them. After installation, load the two files
from `@gytx-ai-slops/cxx-draft-index/std-index.json` and
`@gytx-ai-slops/cxx-draft-index/link-map.json`. The package root also resolves
to `std-index.json`.

## License

Apache-2.0
