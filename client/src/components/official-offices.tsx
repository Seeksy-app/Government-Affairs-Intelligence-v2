import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pageSize, type DirectoryPage } from "@shared/public-offices";

export function OfficialOffices({ staff = false }: { staff?: boolean }) {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [chamber, setChamber] = useState("");
  const [page, setPage] = useState(0);
  const { data, isError, isFetching, refetch } = useQuery<DirectoryPage>({
    queryKey: ["/api/public-offices", q, chamber, page],
    queryFn: async ({ signal }) => {
      const res = await fetch(
        "/api/public-offices?" +
          new URLSearchParams({ q, chamber, page: String(page) }),
        { signal, credentials: "include" },
      );
      if (!res.ok) throw Error("Directory unavailable");
      return res.json();
    },
    retry: false,
    staleTime: 60000,
  });
  const link = "font-semibold underline underline-offset-4";
  const relevant = chamber ? [chamber] : ["House", "Senate"];
  const missing = relevant.filter(
    (c) => !data?.sources.some((s) => s.chamber === c && s.checked && s.count),
  );
  const noSource = data && missing.length === relevant.length;
  const lastPage = data
    ? Math.max(0, Math.ceil(data.total / pageSize) - 1)
    : page;
  useEffect(() => {
    if (data && !isFetching && !isError && !noSource && page > lastPage)
      setPage(lastPage);
  }, [data, isFetching, isError, noSource, page, lastPage]);
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5 text-sm shadow-sm">
      <h2 className="ga-serif text-2xl font-semibold">
        {staff
          ? "Find staff through a congressional office"
          : "House and Senate offices"}
      </h2>
      {staff && (
        <p>
          Use the House directory to look up a staff member by name or role. For
          Senate staff, confirm the role with the office. Results below are
          member offices.
        </p>
      )}
      <div className="flex flex-wrap gap-4 text-primary">
        <a
          className={link}
          href="https://directory.house.gov/"
          target="_blank"
          rel="noopener noreferrer"
        >
          House staff lookup ↗
        </a>
        <a
          className={link}
          href="https://www.senate.gov/senators/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Senate offices ↗
        </a>
        <a
          className={link}
          href="https://www.house.gov/representatives"
          target="_blank"
          rel="noopener noreferrer"
        >
          House offices ↗
        </a>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setQ(input.trim());
        }}
      >
        <Input
          aria-label="Member, state or district"
          className="min-w-40 flex-1"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Member, state or district (VA01)"
          maxLength={100}
        />
        <select
          className="rounded-md border bg-background px-2"
          aria-label="Chamber"
          value={chamber}
          onChange={(e) => {
            setChamber(e.target.value);
            setPage(0);
            setQ(input.trim());
          }}
        >
          <option value="">Both chambers</option>
          <option>House</option>
          <option>Senate</option>
        </select>
        <Button>Search offices</Button>
      </form>
      {data?.sources.map((s) => (
        <p key={s.url} className="text-xs text-muted-foreground">
          <a
            className={link}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {s.label}
          </a>
          {s.count != null && " · " + s.count + " listings"}
          {s.published && " · Published " + s.published} ·{" "}
          {s.checked
            ? "Checked " + new Date(s.checked).toLocaleString()
            : "Unavailable"}
        </p>
      ))}
      <p className="text-muted-foreground">
        Confirm service with the office before relying on a listing.{" "}
        {data?.note}
      </p>
      {isError || noSource ? (
        <p role="alert">
          Office listings unavailable. Use the official links above.{" "}
          <button className={link} onClick={() => refetch()}>
            Retry
          </button>
        </p>
      ) : !data || page > lastPage ? (
        <p role="status">Checking official sources…</p>
      ) : (
        <>
          {missing.length > 0 && (
            <p role="alert">
              Partial coverage. {missing.join(" and ")} listings unavailable.{" "}
              <button className={link} onClick={() => refetch()}>
                Retry
              </button>
            </p>
          )}
          <p role="status">
            {data.total
              ? page * pageSize +
                1 +
                "–" +
                (page * pageSize + data.rows.length) +
                " of " +
                data.total +
                " offices"
              : "No matches in the available listings."}{" "}
            {q && " Search: " + q}
          </p>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.rows.map((r) => (
              <li key={r.name + r.office} className="rounded-lg border p-4">
                <p className="text-xs font-semibold text-muted-foreground">
                  {r.role} · {r.office}
                </p>
                <h3 className="my-2 text-base font-semibold">{r.name}</h3>
                <div className="flex flex-wrap gap-3 text-primary">
                  {r.phone && (
                    <a
                      className={link}
                      href={"tel:" + r.phone.replace(/\D/g, "")}
                    >
                      {r.phone}
                    </a>
                  )}
                  {r.website && (
                    <a
                      className={link}
                      href={r.website}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Office website
                    </a>
                  )}
                  {r.contact && (
                    <a
                      className={link}
                      href={r.contact}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Contact page
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex gap-3">
            <Button
              variant="outline"
              disabled={!page || isFetching}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={(page + 1) * pageSize >= data.total || isFetching}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
