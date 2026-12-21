import { useSearchParams } from "react-router-dom";

export function SearchBar() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  return (
    <form
      className="search-bar"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const q = String(
          new FormData(event.currentTarget).get("q") ?? "",
        ).trim();
        setParams(q ? { q } : {}, { replace: true });
      }}
    >
      <input
        key={query}
        name="q"
        defaultValue={query}
        type="search"
        aria-label="Search symbols"
        placeholder="Search names, e.g. std::vector"
        autoFocus
      />
      <button type="submit">Search</button>
    </form>
  );
}
