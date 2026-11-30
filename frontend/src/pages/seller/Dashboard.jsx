import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownToLine,
  BarChart3,
  Clock3,
  FileSpreadsheet,
  FileText,
  Package,
  ShoppingBag,
  Store,
  TrendingUp,
} from "lucide-react";
import { getMyProductsRequest } from "../../services/products";
import { listSellingOrdersRequest } from "../../services/orders";
import { listAdminSalesRequest } from "../../services/admin";
import { money } from "../../utils/money";
import { downloadSalesExcel, downloadSalesPdf } from "../../utils/salesReports";

const STATUS_LABELS = {
  pending: "Aguardando pagamento",
  paid: "Pago",
  shipped: "Enviado",
  cancelled: "Cancelado",
};
const PERIODS = [
  { value: "30", label: "Últimos 30 dias" },
  { value: "90", label: "Últimos 90 dias" },
  { value: "all", label: "Todo o período" },
];

const lineTotal = sale => Number(sale.item.unitPrice) * Number(sale.item.quantity);
const isConfirmed = sale => sale.status === "paid" || sale.status === "shipped";
const dateLabel = value => value
  ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value))
  : "—";

function getPeriodStart(period) {
  if (period === "all") return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - Number(period) + 1);
  return start;
}

function MetricCard({ icon: Icon, label, value, detail, tone = "blue" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
  };
  return (
    <div className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-black tracking-tight text-slate-900">{value}</p>
        </div>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tones[tone]}`}><Icon size={21} /></span>
      </div>
      {detail && <p className="mt-3 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

export default function Dashboard({ adminView = false }) {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [period, setPeriod] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const requests = adminView
      ? [Promise.resolve({ products: [] }), listAdminSalesRequest()]
      : [getMyProductsRequest(), listSellingOrdersRequest()];
    Promise.allSettled(requests)
      .then(([productResult, salesResult]) => {
        if (!active) return;
        if (productResult.status === "fulfilled") setProducts(productResult.value.products ?? []);
        if (salesResult.status === "rejected") throw salesResult.reason;
        const salesData = adminView ? salesResult.value.sales : salesResult.value.orders;
        setSales(salesData ?? []);
      })
      .catch(requestError => {
        if (active) setError(requestError.message || "Não foi possível carregar os dados das vendas.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [adminView]);

  const visibleSales = useMemo(() => {
    const start = getPeriodStart(period);
    return sales
      .filter(sale => !start || (sale.creationDate && new Date(sale.creationDate) >= start))
      .map(sale => ({ ...sale, statusLabel: STATUS_LABELS[sale.status] ?? sale.status }))
      .sort((a, b) => new Date(b.creationDate ?? 0) - new Date(a.creationDate ?? 0));
  }, [sales, period]);

  const metrics = useMemo(() => {
    const confirmed = visibleSales.filter(isConfirmed);
    const pending = visibleSales.filter(sale => sale.status === "pending");
    const confirmedOrderIds = new Set(confirmed.map(sale => sale.orderId));
    const pendingOrderIds = new Set(pending.map(sale => sale.orderId));
    const revenue = confirmed.reduce((sum, sale) => sum + lineTotal(sale), 0);
    const units = confirmed.reduce((sum, sale) => sum + Number(sale.item.quantity), 0);
    return {
      revenue,
      orders: confirmedOrderIds.size,
      units,
      pendingOrders: pendingOrderIds.size,
      pendingValue: pending.reduce((sum, sale) => sum + lineTotal(sale), 0),
      averageTicket: confirmedOrderIds.size ? revenue / confirmedOrderIds.size : 0,
    };
  }, [visibleSales]);

  const monthlySales = useMemo(() => {
    const now = new Date();
    const buckets = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(date),
        revenue: 0,
      };
    });
    const byKey = new Map(buckets.map(bucket => [bucket.key, bucket]));
    visibleSales.filter(isConfirmed).forEach(sale => {
      if (!sale.creationDate) return;
      const date = new Date(sale.creationDate);
      const bucket = byKey.get(`${date.getFullYear()}-${date.getMonth()}`);
      if (bucket) bucket.revenue += lineTotal(sale);
    });
    return buckets;
  }, [visibleSales]);

  const topProducts = useMemo(() => {
    const grouped = new Map();
    visibleSales.filter(isConfirmed).forEach(sale => {
      const product = grouped.get(sale.item.title) ?? { title: sale.item.title, units: 0, revenue: 0 };
      product.units += Number(sale.item.quantity);
      product.revenue += lineTotal(sale);
      grouped.set(sale.item.title, product);
    });
    return [...grouped.values()].sort((a, b) => b.units - a.units).slice(0, 5);
  }, [visibleSales]);

  const periodLabel = PERIODS.find(option => option.value === period)?.label ?? "Todo o período";
  const chartMax = Math.max(...monthlySales.map(month => month.revenue), 1);

  if (loading) return <div className="card p-6 text-slate-500" role="status">Carregando dados das vendas...</div>;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-medium text-slate-500">{adminView ? "Consolidado do marketplace" : "Resumo do seu negócio"}</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight">{adminView ? "Vendas da plataforma" : "Dashboard de vendas"}</h2>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="sales-period">Período do relatório</label>
          <select id="sales-period" className="input min-w-48 py-2.5" value={period} onChange={event => setPeriod(event.target.value)}>
            {PERIODS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <button type="button" onClick={() => downloadSalesExcel(visibleSales, periodLabel, metrics, adminView)} className="btn-secondary gap-2 py-2.5">
            <FileSpreadsheet size={18} /> Baixar Excel
          </button>
          <button type="button" onClick={() => downloadSalesPdf(visibleSales, periodLabel, metrics, adminView)} className="btn-primary gap-2 py-2.5">
            <FileText size={18} /> Baixar PDF
          </button>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      <section aria-label="Indicadores de vendas" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard icon={TrendingUp} label="Faturamento confirmado" value={money(metrics.revenue)} detail={periodLabel} tone="green" />
        <MetricCard icon={ShoppingBag} label="Pedidos confirmados" value={metrics.orders} detail={`Ticket médio ${money(metrics.averageTicket)}`} tone="blue" />
        <MetricCard icon={Package} label="Itens vendidos" value={metrics.units} detail="Somente pedidos pagos ou enviados" tone="violet" />
        <MetricCard icon={Clock3} label="Aguardando pagamento" value={metrics.pendingOrders} detail={`${money(metrics.pendingValue)} em pedidos pendentes`} tone="amber" />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="card min-w-0 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <BarChart3 className="text-dts-600" size={20} />
            <div>
              <h3 className="font-black">Faturamento mensal</h3>
              <p className="text-xs text-slate-500">Vendas confirmadas nos últimos seis meses</p>
            </div>
          </div>
          <div className="mt-6 flex h-48 items-end gap-2 sm:gap-4" role="img" aria-label="Gráfico de faturamento confirmado por mês">
            {monthlySales.map(month => (
              <div key={month.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <span className="max-w-full truncate text-center text-[10px] font-medium text-slate-500 sm:text-xs">{month.revenue ? money(month.revenue) : "—"}</span>
                <div className="flex w-full flex-1 items-end rounded-t-lg bg-slate-50">
                  <div className="w-full rounded-t-lg bg-dts-600 transition-all" style={{ height: `${month.revenue ? Math.max((month.revenue / chartMax) * 100, 5) : 2}%` }} />
                </div>
                <span className="text-xs capitalize text-slate-500">{month.label.replace(".", "")}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <TrendingUp className="text-dts-600" size={20} />
            <div>
              <h3 className="font-black">Produtos mais vendidos</h3>
              <p className="text-xs text-slate-500">Por quantidade confirmada no período</p>
            </div>
          </div>
          {topProducts.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">Ainda não há vendas confirmadas neste período.</p>
          ) : (
            <div className="mt-5 space-y-4">
              {topProducts.map((product, index) => (
                <div key={product.title} className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-sm font-bold text-slate-600">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{product.title}</p>
                    <p className="text-xs text-slate-500">{product.units} {product.units === 1 ? "unidade" : "unidades"}</p>
                  </div>
                  <b className="text-sm">{money(product.revenue)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 sm:px-6">
          <div>
            <h3 className="font-black">Vendas e pedidos</h3>
            <p className="mt-1 text-sm text-slate-500">{visibleSales.length} {visibleSales.length === 1 ? "item" : "itens"} no período selecionado</p>
          </div>
          {adminView ? (
            <Link to="/admin/users" className="inline-flex items-center gap-2 text-sm font-semibold text-dts-700 hover:text-dts-900">
              Ver usuários <ArrowDownToLine className="rotate-[-90deg]" size={16} />
            </Link>
          ) : (
            <Link to="/seller/orders" className="inline-flex items-center gap-2 text-sm font-semibold text-dts-700 hover:text-dts-900">
              Ver pedidos recebidos <ArrowDownToLine className="rotate-[-90deg]" size={16} />
            </Link>
          )}
        </div>
        {visibleSales.length === 0 ? (
          <div className="p-10 text-center">
            <ShoppingBag className="mx-auto text-slate-300" size={32} />
            <p className="mt-3 font-semibold">Nenhuma venda neste período</p>
            <p className="mt-1 text-sm text-slate-500">Altere o período ou anuncie um produto para começar.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full ${adminView ? "min-w-[820px]" : "min-w-[680px]"} text-left text-sm`}>
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold sm:px-6">Produto / pedido</th>
                  {adminView && <th className="px-5 py-3 font-semibold">Vendedor</th>}
                  <th className="px-5 py-3 font-semibold">Data</th>
                  <th className="px-5 py-3 text-right font-semibold">Quantidade</th>
                  <th className="px-5 py-3 text-right font-semibold">Valor</th>
                  <th className="px-5 py-3 font-semibold sm:pr-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSales.map(sale => (
                  <tr key={sale.id ?? `${sale.orderId}-${sale.item.title}`} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4 sm:px-6">
                      <p className="max-w-xs truncate font-semibold text-slate-900">{sale.item.title}</p>
                      <p className="mt-1 text-xs text-slate-500">Pedido #{sale.orderId}</p>
                    </td>
                    {adminView && <td className="px-5 py-4 text-slate-600">{sale.sellerName}</td>}
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{dateLabel(sale.creationDate)}</td>
                    <td className="px-5 py-4 text-right text-slate-600">{sale.item.quantity}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-right font-bold">{money(lineTotal(sale))}</td>
                    <td className="px-5 py-4 sm:pr-6">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${sale.status === "paid" || sale.status === "shipped" ? "bg-emerald-50 text-emerald-700" : sale.status === "pending" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
                        {sale.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {adminView ? (
          <>
            <Link className="btn-secondary justify-start gap-2" to="/admin/products"><Store size={18} /> Gerenciar anúncios</Link>
            <Link className="btn-secondary justify-start gap-2" to="/admin/users"><Package size={18} /> Gerenciar usuários</Link>
          </>
        ) : (
          <>
            <Link className="btn-secondary justify-start gap-2" to="/seller/products"><Store size={18} /> Gerenciar meus produtos <span className="ml-auto text-sm text-slate-500">{products.length}</span></Link>
            <Link className="btn-secondary justify-start gap-2" to="/seller/orders"><Package size={18} /> Acompanhar pedidos recebidos</Link>
          </>
        )}
      </div>
    </div>
  );
}
