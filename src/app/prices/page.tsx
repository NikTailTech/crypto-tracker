"use client";

import { useEffect, useState, useRef } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
  PRICE_CURRENCIES,
  type PriceCurrency,
  type PricesMultiMap,
} from "@/lib/priceTypes";

export default function PricesPage() {
  const [prices, setPrices] = useState<PricesMultiMap>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const newSymbolRef = useRef<HTMLInputElement>(null);

  const loadPrices = () =>
    fetch("/api/prices")
      .then((r) => r.json())
      .then((data: PricesMultiMap) => {
        setPrices(typeof data === "object" && data !== null ? data : {});
      });

  useEffect(() => {
    loadPrices().finally(() => setLoading(false));
  }, []);

  const updatePrice = (
    symbol: string,
    currency: PriceCurrency,
    value: string,
  ) => {
    setPrices((prev) => ({
      ...prev,
      [symbol]: { ...(prev[symbol] ?? {}), [currency]: value },
    }));
  };

  const removePrice = (symbol: string) => {
    setPrices((prev) => {
      const next = { ...prev };
      delete next[symbol];
      return next;
    });
  };

  const addPrice = () => {
    const symbol = newSymbolRef.current?.value?.trim().toUpperCase();
    if (!symbol) return;
    setPrices((prev) => ({
      ...prev,
      [symbol]: prev[symbol] ?? { CHF: "", EUR: "", USD: "" },
    }));
    if (newSymbolRef.current) newSymbolRef.current.value = "";
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prices),
      });
      const data = await res.json();
      if (res.ok) {
        setPrices(data as PricesMultiMap);
        setMessage("Prices saved.");
      } else {
        setMessage((data as { error?: string }).error ?? "Failed to save");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshKraken = async () => {
    if (Object.keys(prices).length === 0) {
      setMessage(
        "Add at least one token in Prices before refreshing from Kraken.",
      );
      return;
    }

    setRefreshing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/prices/refresh", { method: "POST" });
      const data = (await res.json()) as {
        error?: string;
        prices?: PricesMultiMap;
        updatedAt?: string;
        updatedAssets?: string[];
      };
      if (!res.ok) {
        setMessage(data.error ?? "Failed to refresh from Kraken");
        return;
      }
      await loadPrices();
      const assets =
        data.updatedAssets && data.updatedAssets.length > 0
          ? data.updatedAssets.join(", ")
          : "supported assets";
      setMessage(
        `Updated ${assets} from Kraken${
          data.updatedAt ? ` · ${new Date(data.updatedAt).toLocaleString()}` : ""
        }.`,
      );
    } catch {
      setMessage("Failed to refresh from Kraken");
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <p className="text-zinc-500">Loading prices…</p>
      </div>
    );
  }

  const entries = Object.entries(prices).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-zinc-100">Prices</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={handleRefreshKraken}
            disabled={refreshing || saving}
          >
            {refreshing ? "Refreshing…" : "Refresh from Kraken"}
          </Button>
          <Button onClick={handleSave} disabled={saving || refreshing}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      {message && (
        <p
          className={
            message.startsWith("Prices saved") ||
            message.startsWith("Updated")
              ? "text-green-400"
              : "text-red-400"
          }
        >
          {message}
        </p>
      )}

      <Card title="Current prices">
        <p className="text-sm text-zinc-500 mb-4">
          Store CHF, EUR, and USD quotes per asset. Portfolio valuation prefers
          CHF. Add the tokens you track first, then use Refresh from Kraken for
          supported assets (BTC, ETH, ADA, USD).
        </p>
        {entries.length === 0 ? (
          <p className="text-zinc-500">
            No prices yet. Add at least one token below before refreshing from
            Kraken.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-700 text-zinc-400">
                  <th className="pb-2 pr-4 font-medium">Asset</th>
                  {PRICE_CURRENCIES.map((c) => (
                    <th key={c} className="pb-2 pr-4 font-medium">
                      {c}
                    </th>
                  ))}
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(([symbol, byCurrency]) => (
                  <tr
                    key={symbol}
                    className="border-b border-zinc-800/80 align-middle"
                  >
                    <td className="py-3 pr-4 font-mono font-medium text-zinc-200">
                      {symbol}
                    </td>
                    {PRICE_CURRENCIES.map((currency) => (
                      <td key={currency} className="py-3 pr-4">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={byCurrency[currency] ?? ""}
                          onChange={(e) =>
                            updatePrice(symbol, currency, e.target.value)
                          }
                          placeholder="—"
                          className="w-full min-w-[110px] rounded-lg border border-zinc-700 bg-zinc-800/50 px-3 py-2 text-zinc-100 placeholder:text-zinc-500"
                        />
                      </td>
                    ))}
                    <td className="py-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-400 hover:text-red-300"
                        onClick={() => removePrice(symbol)}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-zinc-800">
          <p className="text-xs text-zinc-500 mb-2">Add a coin</p>
          <div className="flex flex-wrap gap-2">
            <input
              ref={newSymbolRef}
              type="text"
              placeholder="Symbol (e.g. SOL)"
              className="w-28 rounded-lg border border-zinc-700 bg-zinc-800/50 px-3 py-2 text-sm placeholder:text-zinc-500"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addPrice();
                }
              }}
            />
            <Button variant="secondary" size="sm" onClick={addPrice}>
              Add
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
