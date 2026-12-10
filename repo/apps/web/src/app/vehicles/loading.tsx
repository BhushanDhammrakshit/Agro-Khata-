import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageLoading } from "@/components/ui/PageLoading";
import { inputClass } from "@/components/ui/styles";

export default function Loading() {
  return (
    <AppShell title="Vehicles">
      <div className="flex flex-col gap-6">
        <Card>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Add Vehicle</div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Vehicle Number *</label>
              <input readOnly placeholder="MH-12 AB 1234" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Vehicle Name / Type</label>
              <input readOnly placeholder="e.g. Tata 407, Tempo" className={inputClass} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Load Capacity</label>
              <input readOnly placeholder="e.g. 2 Ton, 1500 Kg" className={inputClass} />
            </div>
            <div className="flex items-end justify-end gap-2 sm:col-span-2 lg:col-span-1">
              <Button type="button">Add Vehicle</Button>
            </div>
          </div>
        </Card>
        <PageLoading variant="table" />
      </div>
    </AppShell>
  );
}
