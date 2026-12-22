export function LiveToggle({
  live,
  onChange,
}: {
  live: boolean;
  onChange: (live: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={live}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      Live
    </label>
  );
}
