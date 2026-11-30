
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock3,
  ShieldAlert,
  ShieldCheck,
  Printer,
} from "lucide-react";

import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { getOrderPaymentStatusRequest } from "../services/orders";

const VARIANTS = {
  success: {
    icon: Clock3,
    color: "text-amber-600",
    title: "Pagamento em processamento",
    description:
      "Assim que o Mercado Pago confirmar o pagamento, seu pedido será atualizado automaticamente.",
  },
  approved: {
    icon: CheckCircle2,
    color: "text-emerald-600",
    title: "Pagamento aprovado!",
    description:
      "Seu pagamento foi confirmado e seu pedido está registrado na DTS.",
  },
  confirming: {
    icon: Clock3,
    color: "text-amber-600",
    title: "Pagamento aprovado, confirmando seu pedido",
    description:
      "Estamos atualizando seu pedido. Aguarde alguns instantes.",
  },
  failure: {
    icon: ShieldAlert,
    color: "text-red-600",
    title: "Pagamento não aprovado",
    description:
      "Não foi possível concluir o pagamento. Consulte seus pedidos para mais informações.",
  },
  pending: {
    icon: Clock3,
    color: "text-amber-600",
    title: "Pagamento pendente",
    description:
      "Estamos aguardando a confirmação do pagamento. Para Pix, a atualização acontece automaticamente.",
  },
};

function resolveVariant(routeVariant, orderStatus, mpStatus) {
  if (orderStatus === "paid" || orderStatus === "shipped") {
    return "approved";
  }

  if (orderStatus === "cancelled") {
    return "failure";
  }

  if (mpStatus === "rejected" || mpStatus === "cancelled") {
    return "failure";
  }

  if (mpStatus === "approved") {
    return "confirming";
  }

  if (mpStatus === "pending" || mpStatus === "in_process") {
    return "pending";
  }

  return routeVariant === "success"
    ? "confirming"
    : routeVariant;
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(
    value.includes("Z") || value.includes("+")
      ? value
      : `${value.replace(" ", "T")}Z`
  );

  return date.toLocaleString("pt-BR", {
    timeZone: "America/Fortaleza",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function paymentMethodName(method) {
  const methods = {
    bank_transfer: "Pix",
    credit_card: "Cartão de crédito",
    debit_card: "Cartão de débito",
    account_money: "Dinheiro em conta",
    mercado_pago: "Mercado Pago",
  };

  return methods[method] || method || "Mercado Pago";
}

export default function CheckoutResult({ variant }) {
  const [searchParams] = useSearchParams();
  const { clear, cartReady } = useCart();
  const { user, authLoading } = useAuth();

  const [status, setStatus] = useState(null);
  const [receiptData, setReceiptData] = useState(null);
  const [error, setError] = useState(null);

  const clearedRef = useRef(false);

  const orderId = searchParams.get("external_reference");
  const mpStatus =
    searchParams.get("status") ||
    searchParams.get("collection_status");

  const resolved = resolveVariant(variant, status, mpStatus);
  const {
    icon: DefaultIcon,
    color,
    title,
    description,
  } = VARIANTS[resolved] || VARIANTS.pending;

  const Icon =
    status === "paid" || status === "shipped"
      ? ShieldCheck
      : DefaultIcon;

  const needsLogin =
    !authLoading && (!user || error?.status === 401);

  const loginUrl = `/login?next=${encodeURIComponent(
    `/checkout/${variant}?${searchParams.toString()}`
  )}`;

  useEffect(() => {
    setStatus(null);
    setReceiptData(null);
    setError(null);
    clearedRef.current = false;

    if (!orderId || authLoading || !user || !cartReady) {
      return undefined;
    }

    let active = true;
    let interval = null;

    const poll = async () => {
      try {
        const response =
          await getOrderPaymentStatusRequest(orderId);

        if (!active) return;

        if (typeof response.orderStatus !== "string") {
          throw new Error(
            "A API retornou uma resposta inválida ao consultar o pedido."
          );
        }

        setError(null);
        setStatus(response.orderStatus);
        setReceiptData(response.receipt ?? null);

        const paid =
          response.orderStatus === "paid" ||
          response.orderStatus === "shipped";

        if (paid && !clearedRef.current) {
          clearedRef.current = true;
          clear();
        }

        const terminalStatus = [
          "paid",
          "shipped",
          "cancelled",
        ].includes(response.orderStatus);

        if (terminalStatus && interval) {
          clearInterval(interval);
          interval = null;
        }
      } catch (err) {
        if (active) {
          setError(err);
        }
      }
    };

    poll();

    window.addEventListener("focus", poll);
    interval = setInterval(poll, 4000);

    return () => {
      active = false;
      window.removeEventListener("focus", poll);

      if (interval) {
        clearInterval(interval);
      }
    };
  }, [orderId, clear, authLoading, user?.id, cartReady]);

  const problem = !orderId
    ? "O link não contém o número do pedido. Acesse Meus pedidos para acompanhar sua compra."
    : needsLogin
      ? "Entre na mesma conta usada na compra para consultar a confirmação do pagamento."
      : error?.message;

  const isApproved =
    status === "paid" || status === "shipped";

  const displayedTitle = problem
    ? "Não foi possível consultar o pedido"
    : status === "paid" || status === "shipped"
      ? "Pagamento confirmado"
      : status === "cancelled"
        ? "Pedido cancelado"
        : !status
          ? "Consultando pagamento…"
          : title;

  const displayedDescription = problem
    ? problem
    : isApproved
      ? "Seu pagamento foi confirmado. Acompanhe sua compra em Meus pedidos."
      : status === "cancelled"
        ? "Este pedido foi cancelado. Você pode iniciar uma nova compra."
        : description;

  return (
    <main className="container-dts py-16">
      <div className="card mx-auto max-w-2xl p-6 text-center sm:p-10">
        <Icon className={`mx-auto ${color}`} size={52} />

        <h1 className="mt-5 text-2xl font-black">
          {displayedTitle}
        </h1>

        <p
          role={problem ? "alert" : "status"}
          className="mx-auto mt-2 max-w-md text-slate-500"
        >
          {displayedDescription}
        </p>

        {status && (
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Status atual do pedido: {status}
          </p>
        )}

        {isApproved && receiptData && (
          <section
            id="dts-payment-receipt"
            className="mt-8 rounded-xl border border-slate-200 p-5 text-left"
          >
            <div className="text-center">
              <CheckCircle2
                className="mx-auto text-emerald-600"
                size={38}
              />

              <h2 className="mt-2 text-xl font-bold">
                Comprovante de pagamento
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Digital Trading & Selling
              </p>

              <p className="mt-4 text-3xl font-black text-emerald-600">
                {formatMoney(receiptData.total)}
              </p>

              <span className="mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-700">
                Pagamento confirmado
              </span>
            </div>

            <hr className="my-5 border-slate-200" />

            <div className="space-y-2 text-sm">
              <p>
                <strong>Pedido:</strong> #{receiptData.orderId}
              </p>

              <p>
                <strong>Comprador:</strong>{" "}
                {receiptData.buyerName}
              </p>

              <p>
                <strong>Data do pedido:</strong>{" "}
                {formatDate(receiptData.orderDate)}
              </p>

              <p>
                <strong>Confirmação:</strong>{" "}
                {formatDate(receiptData.confirmedAt)}
              </p>

              <p>
                <strong>Pagamento:</strong>{" "}
                {paymentMethodName(receiptData.paymentMethod)}
              </p>
            </div>

            <hr className="my-5 border-slate-200" />

            <h3 className="mb-3 font-bold">
              Produtos adquiridos
            </h3>

            <div className="space-y-3">
              {receiptData.items?.map((item, index) => (
                <div
                  key={`${item.title}-${index}`}
                  className="flex justify-between gap-3 border-b border-slate-100 pb-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {item.title}
                    </p>

                    <p className="text-slate-500">
                      {item.quantity} x{" "}
                      {formatMoney(item.unitPrice)}
                    </p>
                  </div>

                  <strong className="whitespace-nowrap">
                    {formatMoney(item.subtotal)}
                  </strong>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-between text-lg font-black">
              <span>Total pago</span>

              <span className="text-emerald-600">
                {formatMoney(receiptData.total)}
              </span>
            </div>

            <p className="mt-5 text-center text-xs text-slate-500">
              Comprovante informativo emitido pela DTS com
              base nos dados registrados no pedido.
            </p>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-secondary mt-5 w-full print:hidden"
            >
              <Printer size={18} className="mr-2 inline" />
              Imprimir ou salvar em PDF
            </button>
          </section>
        )}

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row print:hidden">
          {needsLogin && (
            <Link to={loginUrl} className="btn-primary">
              Entrar na minha conta
            </Link>
          )}

          <Link to="/account/orders" className="btn-primary">
            Ver meus pedidos
          </Link>

          <Link to="/search" className="btn-secondary">
            Continuar comprando
          </Link>
        </div>
      </div>
    </main>
  );
}
