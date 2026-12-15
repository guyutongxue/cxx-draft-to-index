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

The JSON uses `⟨name⟩` for exposition-only names and placeholders.
For example, `⟨some-name⟩` retains the draft's spelling and `int⟨N⟩_t` marks only the placeholder.
The browser shows the marked text in italics without the brackets. Search accepts either spelling. Regenerate older indexes with `pnpm extract`
because the spelling also affects symbol IDs and bookmarks.

Links in declarations and type information open the corresponding indexed symbol.
Lookup uses the enclosing classes and namespaces, including inline namespaces,
namespace aliases, and simple type aliases. Template arguments are linked separately.
The browser can match explicit specializations by spelling. It does not instantiate
templates or perform overload resolution, so ambiguous references remain plain text.

## License

Apache-2.0
