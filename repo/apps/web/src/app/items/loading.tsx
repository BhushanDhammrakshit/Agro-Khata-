import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageLoading } from "@/components/ui/PageLoading";
import { inputClass } from "@/components/ui/styles";

export default function Loading() {
  return (
    <AppShell title="Items">
      <div className="flex flex-col gap-6">
        <Card>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Add Item</div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
              <label className="text-sm font-medium text-slate-700">Item name</label>
              <input readOnly placeholder="e.g. Tomato" className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">UOM</label>
              <input readOnly placeholder="KG" className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Sale price</label>
              <input readOnly type="number" step="0.01" className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">GST %</label>
              <input readOnly type="number" step="0.01" className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">HSN code</label>
              <input readOnly className={inputClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700">Opening stock</label>
              <input readOnly type="number" step="0.001" className={inputClass} />
            </div>
            <div className="col-span-full flex items-end justify-end gap-2">
              <Button type="button" className="whitespace-nowrap">Add item</Button>
            </div>
          </div>
        </Card>
        <PageLoading variant="table" />
      </div>
    </AppShell>
  );
}
