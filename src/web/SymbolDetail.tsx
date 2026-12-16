import { useContext, type ReactNode } from "react";
import type { Parameter, TemplateParameter } from "../share/types";
import { formatRawCode } from "./code";
import { CppreferenceContext } from "./dataContext";
import { SymbolBadges } from "./SymbolBadge";
import { SymbolCard } from "./SymbolCard";
import { Code, SymbolLink, SymbolName } from "./SymbolName";
import {
  signatureSuffix,
  ancestors,
  displayName,
  namespacePath,
  type IndexedSymbol,
} from "./symbolIndex";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="symbol-detail-section">
      <h2 className="symbol-detail-section-title">{title}</h2>
      {children}
    </section>
  );
}

function parameterType(p: Parameter | TemplateParameter) {
  if ("templateParams" in p && p.templateParams) {
    const kind =
      p.kind === "ttConcept"
        ? "concept"
        : p.kind === "ttType"
          ? "class"
          : "auto";
    return `template <${p.templateParams.map((pp) => pp.raw).join(", ")}> ${kind}`;
  }
  return p.type || "typename";
}

function ParamTable({
  entry,
  params,
}: {
  entry: IndexedSymbol;
  params: (Parameter | TemplateParameter)[];
}) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Type</th>
          <th>Name</th>
          <th>Default</th>
        </tr>
      </thead>
      <tbody>
        {params.map((p, i) => (
          <tr key={i}>
            <td>
              <Code entry={entry}>{parameterType(p)}</Code>
              {p.pack && "..."}
            </td>
            <td className="name-col">
              <SymbolName name={p.name ?? ""} />
            </td>
            <td className="dim">
              <Code entry={entry}>{p.defaultArg ?? ""}</Code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SymbolHeading({ entry }: { entry: IndexedSymbol }) {
  const { symbol, headers } = entry;
  const links = useContext(CppreferenceContext);
  const path = entry.parent ? undefined : links[symbol.id];
  const chain = ancestors(entry);
  const ns = namespacePath(chain[0].symbol);
  return (
    <header className="symbol-detail-header">
      <h1 className="symbol-detail-name-container">
        <span className="symbol-detail-prefix">
          {chain.map(
            ({ symbol: s }, i) =>
              "templateParams" in s && (
                <Code
                  key={i}
                  entry={entry}
                >{`${"  ".repeat(i)}template <${s.templateParams.map((p) => p.raw).join(", ")}>\n`}</Code>
              ),
          )}
          {ns && <SymbolName name={ns + "::"} />}
          {chain.slice(0, -1).map((parent) => {
            const s = parent.symbol;
            const args =
              "templateArgs" in s
                ? s.templateArgs
                : "templateParams" in s
                  ? s.templateParams.map((p) => p.name || "_")
                  : null;
            return (
              <span key={parent.path}>
                <SymbolLink entry={parent} className="definition-link">
                  <SymbolName name={s.name} />
                </SymbolLink>
                {args && <Code entry={entry}>{`<${args.join(", ")}>`}</Code>}::
              </span>
            );
          })}
        </span>
        <span className="symbol-detail-name">
          <SymbolName name={displayName(symbol)} />
        </span>
        <span className="symbol-detail-postfix">
          <Code entry={entry}>{signatureSuffix(symbol)}</Code>
        </span>
      </h1>
      <div className="symbol-detail-badges">
        {headers.map((header) => (
          <span className="badge badge-tag" key={header}>
            &lt;{header}&gt;
          </span>
        ))}
        <SymbolBadges symbol={symbol} />
        {typeof path === "string" && path.startsWith("cpp/") && (
          <a
            className="definition-link cppreference-link"
            href={
              "https://en.cppreference.com/w/" +
              path.split("/").map(encodeURIComponent).join("/")
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            cppreference <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </header>
  );
}

export function SymbolDetail({ entry }: { entry: IndexedSymbol }) {
  const { symbol, members } = entry;
  function field(title: string, value: string | null | undefined) {
    if (!value) return null;
    return (
      <Section title={title}>
        <code className="meta-value">
          <Code entry={entry}>{value}</Code>
        </code>
      </Section>
    );
  }
  return (
    <article className="symbol-detail-panel">
      <SymbolHeading entry={entry} />

      {"templateParams" in symbol && (
        <Section
          title={`Template Parameters (${symbol.templateParams.length})`}
        >
          <ParamTable entry={entry} params={symbol.templateParams} />
          {symbol.templateRequires && (
            <code>
              requires <Code entry={entry}>{symbol.templateRequires}</Code>
            </code>
          )}
        </Section>
      )}

      {"templateArgs" in symbol && (
        <Section title={`Template Arguments (${symbol.templateArgs.length})`}>
          {symbol.templateArgs.map((arg, i) => (
            <code className="meta-value" key={i}>
              <Code entry={entry}>{arg}</Code>
            </code>
          ))}
        </Section>
      )}

      {"variadic" in symbol && (
        <Section title="Signature">
          {"returnType" in symbol && symbol.returnType && (
            <div className="meta-grid">
              <span className="meta-label">Return type</span>
              <code>
                <Code entry={entry}>{symbol.returnType}</Code>
              </code>
            </div>
          )}
          {symbol.parameters.length > 0 && (
            <ParamTable entry={entry} params={symbol.parameters} />
          )}
          {symbol.signatureRequires && (
            <code>
              requires <Code entry={entry}>{symbol.signatureRequires}</Code>
            </code>
          )}
        </Section>
      )}
      {symbol.kind === "functionLikeMacro" && (
        <Section title="Parameters">
          <code>
            <SymbolName name={symbol.parameters.join(", ")} />
          </code>
        </Section>
      )}

      {"type" in symbol && field("Type", symbol.type)}
      {"initializer" in symbol && field("Initializer", symbol.initializer)}
      {"definition" in symbol && field("Definition", symbol.definition)}
      {"target" in symbol && field("Target", symbol.target)}
      {"targetNamespace" in symbol &&
        field("Target Namespace", symbol.targetNamespace)}
      {"targetType" in symbol && field("Target Type", symbol.targetType)}

      {"base" in symbol && symbol.base.length > 0 && (
        <Section title="Base Classes">
          {symbol.base.map((base, i) => (
            <div key={i} className="meta-grid">
              <span className="meta-label">
                {base.access}
                {base.virtual && " virtual"}
              </span>
              <code>
                <Code entry={entry}>{base.name}</Code>
                {base.expand && "..."}
              </code>
            </div>
          ))}
        </Section>
      )}

      {symbol.kind === "enum" && symbol.enumerators && (
        <Section title={`Enumerators (${symbol.enumerators.length})`}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {symbol.enumerators.map((e, i) => (
                <tr key={i}>
                  <td className="name-col">
                    <SymbolName name={e.name} />
                  </td>
                  <td className="dim">
                    <Code entry={entry}>{e.value ?? ""}</Code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {members.length > 0 && (
        <Section title={`Members (${members.length})`}>
          <div className="member-list">
            {members.map((member) => (
              <SymbolCard key={member.path} entry={member} />
            ))}
          </div>
        </Section>
      )}

      <Section title="Raw Code">
        <pre className="code-block">
          <Code entry={entry}>{formatRawCode(symbol.raw)}</Code>
        </pre>
      </Section>
    </article>
  );
}
