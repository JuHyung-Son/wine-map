import { useEffect, useState } from "react";
import type { BusinessCopy } from "./Business";
import { support, type BusinessLang } from "./businessInquiry";
import { loadCheckout, openOnboarding, type Cycle, type OpenCheckout, type Plan } from "./paddleCheckout";

const planIds: Plan[] = ["standard", "pro", "importer"];
const cycles: Cycle[] = ["monthly", "yearly"];

const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: "center" });

type PlansProps = {
  copy: BusinessCopy;
  cycle: Cycle;
  onCycle: (cycle: Cycle) => void;
  /** Set once Paddle is ready. Without it the cards offer only the preview. */
  openCheckout?: OpenCheckout;
  /** Paid, but Paddle gave no transaction id to open the setup page with. */
  completed: boolean;
};

export function PlansView({copy, cycle, onCycle, openCheckout, completed}: PlansProps) {
  const {billing} = copy;
  const chosenFirst: Cycle[] = cycle === "monthly" ? ["monthly", "yearly"] : ["yearly", "monthly"];
  return <section id="plans">
    <div role="status">
      {completed && <div className="business-confirmation" ref={reveal}>
        <h3>{billing.completed.title}</h3>
        <p>{billing.completed.before}<a href={`mailto:${support}`}>{support}</a>{billing.completed.after}</p>
      </div>}
    </div>
    <h2>{copy.pricingHeading}</h2>
    <p>{copy.value}</p>
    <div className="business-cycle" role="group" aria-label={billing.cycle}>
      {cycles.map(value => <button key={value} type="button" aria-pressed={value === cycle} onClick={() => onCycle(value)}>
        {billing[value]}{value === "yearly" && <> <span>{billing.free}</span></>}
      </button>)}
    </div>
    <div className="business-plans">
      {copy.plans.slice(1).map((plan, index) => <article key={plan} style={{gridRow: `span ${copy.rows.length + 4}`}}>
        <h3>{plan}</h3>
        <dl className="business-prices">
          {chosenFirst.map(key => {
            const [label, ...values] = billing.prices[key];
            return <div key={key}>
              <dt>{label}</dt>
              <dd>{values[index]}</dd>
              {key === "yearly" && key === cycle && <dd className="business-saving">{billing.savings[index]}</dd>}
            </div>;
          })}
        </dl>
        <div className="business-actions">
          {openCheckout && <button type="button" className="btn primary" aria-label={`${billing.subscribe}: ${plan}`}
            onClick={() => openCheckout(planIds[index], cycle, copy.lang as BusinessLang)}>{billing.subscribe}</button>}
          <a className={openCheckout ? undefined : "btn primary"} href="#preview">{copy.primary}</a>
        </div>
        <dl>
          {copy.rows.map(([feature, ...values]) => <div key={feature}>
            <dt>{feature}</dt>
            <dd>{values[index]}</dd>
          </div>)}
        </dl>
      </article>)}
    </div>
    <p>{copy.addons}</p>
    <small>{copy.footnote}</small>
  </section>;
}

export function Plans({copy}: {copy: BusinessCopy}) {
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [openCheckout, setOpenCheckout] = useState<OpenCheckout>();
  const [completed, setCompleted] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void loadCheckout(controller.signal, order => {
      if (!openOnboarding(order, copy.lang as BusinessLang)) setCompleted(true);
    }).then(open => {
      if (!controller.signal.aborted) setOpenCheckout(() => open);
    });
    return () => controller.abort();
  }, [copy.lang]);
  return <PlansView copy={copy} cycle={cycle} onCycle={setCycle} openCheckout={openCheckout} completed={completed} />;
}
