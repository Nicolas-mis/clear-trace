import { removeDeviceAction } from "../device-actions";
import LocalTime from "./LocalTime";
import PairCode from "./PairCode";
import SubmitButton from "./SubmitButton";

export type DeviceRow = {
  id: string;
  name: string;
  created_at: string;
  last_seen_at: string | null;
};

// Tasks 25–27: pair the Chrome extension and manage paired browsers.
export default function DevicesPanel({ devices }: { devices: DeviceRow[] }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5">
      <h2 className="text-sm font-semibold">Paired browsers</h2>
      <p className="mt-1 text-sm text-zinc-500">
        The Clear Trace Chrome extension sends real visits here. The monitored browser shows a
        visible &ldquo;This browser is monitored&rdquo; notice.
      </p>

      {devices.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-100 border-y border-zinc-100">
          {devices.map((d) => (
            <li key={d.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">{d.name}</div>
                <div className="text-xs text-zinc-500">
                  Last sync:{" "}
                  {d.last_seen_at ? <LocalTime iso={d.last_seen_at} /> : "never"}
                </div>
              </div>
              <form action={removeDeviceAction}>
                <input type="hidden" name="id" value={d.id} />
                <SubmitButton
                  pendingText="Removing…"
                  title="Unpair: this browser's extension stops sending visits"
                  className="text-zinc-500 hover:text-red-700 disabled:opacity-50"
                >
                  Remove
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}

      <PairCode />
    </section>
  );
}
