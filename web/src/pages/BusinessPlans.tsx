import { useEffect, useState, type MouseEvent } from "react";
import type { BusinessCopy } from "./Business";
import { FREE_PLAN, REGION_PLAN, support, type BusinessLang, type PlanChoice } from "./businessInquiry";
import { loadCheckout, openOnboarding, type Cycle, type OpenCheckout, type Plan } from "./paddleCheckout";

const planIds: Plan[] = ["standard", "pro"];
const cycles: Cycle[] = ["monthly", "yearly"];

const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: "center" });

type OnChoose = (event: MouseEvent, choice: PlanChoice) => void;

type PlansProps = {
  copy: BusinessCopy;
  /** Opens the inquiry form with this plan selected. */
  onChoose: OnChoose;
  cycle: Cycle;
  onCycle: (cycle: Cycle) => void;
  /** Set once Paddle is ready. Without it the cards offer only the preview. */
  openCheckout?: OpenCheckout;
  /** Paid, but Paddle gave no transaction id to open the setup page with. */
  completed: boolean;
};

export function PlansView({copy, onChoose, cycle, onCycle, openCheckout, completed}: PlansProps) {
  const {billing, free, region} = copy;
  const span = {gridRow: `span ${copy.rows.length + 4}`};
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
      <article style={span}>
        <h3>{FREE_PLAN}</h3>
        <dl className="business-prices">
          <div><dt>{free.price}</dt><dd>{free.amount}</dd></div>
          <div><dt>{free.payment}</dt><dd>{free.noPayment}</dd></div>
        </dl>
        <div className="business-actions">
          <a className="btn" href="#preview" onClick={event => onChoose(event, "free")}>{free.cta}</a>
        </div>
        <dl>
          <div><dt>{free.setup}</dt><dd>{free.amount}</dd></div>
          <div className="business-included"><dt>{free.included}</dt><dd>{free.badge[0]}<span className="business-badge">Verified by winery</span>{free.badge[1]}</dd></div>
        </dl>
      </article>
      {copy.plans.slice(1, 3).map((plan, index) => <article key={plan} style={span}>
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
    <div className="business-region">
      <div>
        <p className="business-region-eyebrow">{region.eyebrow}</p>
        <h3>{REGION_PLAN}</h3>
        <p>{region.text}</p>
      </div>
      <div className="business-region-cta">
        <div>
          <p className="business-region-price">{region.price}</p>
          <p className="business-region-note">{region.note}</p>
        </div>
        <a className="btn" href="#preview" onClick={event => onChoose(event, "region")}>{region.cta}</a>
      </div>
    </div>
    <p>{copy.addons}</p>
    <small>{copy.footnote}</small>
  </section>;
}

export function Plans({copy, onChoose}: {copy: BusinessCopy; onChoose: OnChoose}) {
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
  return <PlansView copy={copy} onChoose={onChoose} cycle={cycle} onCycle={setCycle} openCheckout={openCheckout} completed={completed} />;
}
