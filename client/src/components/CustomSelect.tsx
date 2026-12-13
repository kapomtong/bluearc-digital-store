import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  group?: string;
  badge?: string;
  hint?: string;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  title?: string;
  searchable?: boolean;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "เลือกรายการ...",
  title = "เลือกรายการ",
  searchable = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.group || "").toLowerCase().includes(q) ||
        (opt.hint || "").toLowerCase().includes(q),
    );
  }, [options, query]);

  const groups = useMemo(() => {
    const map = new Map<string, CustomSelectOption[]>();
    for (const opt of filtered) {
      const g = opt.group || "";
      const list = map.get(g) || [];
      list.push(opt);
      map.set(g, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const pickerModal = open ? (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={() => setOpen(false)}
    >
      <div
        className="modal-card custom-select-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3>{title}</h3>
          <button
            type="button"
            className="icon-button"
            onClick={() => setOpen(false)}
            aria-label="ปิด"
          >
            <X size={18} />
          </button>
        </div>

        {(searchable || options.length > 6) && (
          <div className="custom-select-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="พิมพ์ค้นหา..."
              autoFocus
            />
          </div>
        )}

        <div className="custom-select-list">
          {filtered.length === 0 ? (
            <p className="custom-select-empty">ไม่พบรายการที่ค้นหา</p>
          ) : (
            groups.map(([groupName, items]) => (
              <div className="custom-select-group" key={groupName || "__default"}>
                {groupName && <span className="custom-select-group-title">{groupName}</span>}
                {items.map((item) => {
                  const isSelected = item.value === value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      className={isSelected ? "custom-select-option is-selected" : "custom-select-option"}
                      onClick={() => {
                        onChange(item.value);
                        setOpen(false);
                        setQuery("");
                      }}
                    >
                      <span className="custom-select-opt-main">
                        <b>{item.label}</b>
                        {item.hint && <small>{item.hint}</small>}
                      </span>
                      {item.badge && <span className="custom-select-badge">{item.badge}</span>}
                      {isSelected && <Check size={16} className="custom-select-check" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className="custom-select-trigger"
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <span className="custom-select-trigger-copy">
          <b>{selected ? selected.label : placeholder}</b>
          {selected?.badge && <em className="custom-select-badge">{selected.badge}</em>}
        </span>
        <ChevronDown size={16} className="custom-select-chev" />
      </button>
      {typeof document !== "undefined" ? createPortal(pickerModal, document.body) : null}
    </>
  );
}
