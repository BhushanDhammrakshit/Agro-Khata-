import Link from "next/link";

const plans = [
  {
    code: "starter",
    name: "Starter",
    monthly: "₹699",
    annual: "₹6,990",
    description: "For a small shop or a very small rental operation.",
    features: ["1 user", "100 total sales + purchase invoices per month", "Up to 10 active vehicles", "Email support"],
  },
  {
    code: "growth",
    name: "Growth",
    monthly: "₹1,499",
    annual: "₹14,990",
    description: "For a growing business with a small team.",
    features: ["Up to 5 users", "Unlimited invoices", "Unlimited active vehicles", "Priority support"],
    popular: true,
  },
  {
    code: "pro",
    name: "Pro",
    monthly: "₹2,999",
    annual: "₹29,990",
    description: "For established businesses needing guided setup.",
    features: ["Up to 10 users", "Unlimited invoices", "Unlimited active vehicles", "Priority support and guided onboarding"],
  },
];

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-[#fbf7ec] px-4 py-12 text-[#17233f] sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="text-sm font-semibold text-[#42506c] hover:underline">← VajaBaki home</Link>
        <header className="mx-auto mt-10 max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-[#91451f]">Simple plans</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Start free. Choose what fits.</h1>
          <p className="mt-4 text-[#42506c]">Every new business gets 30 days free. No card details required.</p>
        </header>

        <section className="mt-10 grid items-stretch gap-5 md:grid-cols-3" aria-label="Subscription plans">
          {plans.map((plan) => (
            <article key={plan.code} className={`flex flex-col border bg-white p-6 shadow-sm ${plan.popular ? "border-[#2c6661] ring-2 ring-[#2c6661]" : "border-[#cdbf9d]"}`}>
              {plan.popular && <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#2c6661]">Recommended</p>}
              <h2 className="text-2xl font-bold">{plan.name}</h2>
              <p className="mt-2 min-h-10 text-sm text-[#42506c]">{plan.description}</p>
              <p className="mt-6 text-3xl font-bold">{plan.monthly}<span className="text-sm font-medium text-[#42506c]"> / month</span></p>
              <p className="mt-1 text-sm text-[#42506c]">{plan.annual} / year</p>
              <ul className="my-6 flex-1 space-y-3 border-t border-[#e5dcc6] pt-5 text-sm">
                {plan.features.map((feature) => <li key={feature}>✓ {feature}</li>)}
                <li>✓ Sales, purchase, expenses and stock</li>
                <li>✓ GST-ready invoices</li>
                <li>✓ 30-day free trial</li>
              </ul>
              <Link href={`/register?plan=${plan.code}`} className="inline-flex min-h-12 items-center justify-center bg-[#17233f] px-4 text-sm font-bold text-white hover:bg-[#2c6661]">
                Start free trial
              </Link>
            </article>
          ))}
        </section>

        <p className="mx-auto mt-8 max-w-3xl text-center text-sm text-[#42506c]">
          Plans are not auto-charged yet. Contact us before your trial ends to arrange a paid plan.
          GST filing, e-invoicing and e-way bill services are not included.
        </p>
      </div>
    </main>
  );
}
