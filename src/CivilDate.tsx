import { useState, type InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";
import { dateBR, dateTime } from "./domain.ts";

export function CivilDate({
  type,
  onChange,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const [selected, set] = useState(String(props.defaultValue ?? ""));
  const date = String(props.value ?? selected);
  return (
    <span className="range-date">
      <input
        {...props}
        type={type}
        onChange={(e) => {
          set(e.currentTarget.value);
          onChange?.(e);
        }}
      />
      <span aria-hidden="true">
        {date
          ? type === "date"
            ? dateBR(date)
            : dateTime(date)
          : type === "date"
            ? "dd/mm/aaaa"
            : "dd/mm/aaaa hh:mm"}
        <CalendarDays size={17} />
      </span>
    </span>
  );
}
