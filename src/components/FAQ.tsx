import { FAQ_ITEMS } from "@/data/site";

export function FAQ() {
  return (
    <section className="faq" id="faq" aria-labelledby="faq-title">
      <div className="faq__panel">
        <div className="faq__header">
          <div className="faq__heading">
            <span className="faq__accent" aria-hidden="true" />
            <div>
              <p className="faq__eyebrow">OMEGA 2.0 / SUPPORT</p>
              <p className="faq__prompt">GOT QUESTIONS?</p>
            </div>
          </div>
          <span className="faq__question-mark" aria-hidden="true">
            ?
          </span>
        </div>

        <div className="faq__intro">
          <h2 className="faq__title" id="faq-title">
            FREQUENTLY ASKED QUESTIONS
          </h2>
          <p className="faq__subtitle">
            EVERYTHING YOU NEED TO KNOW BEFORE YOU ROLL OUT.
          </p>
        </div>

        <div className="faq__list">
          {FAQ_ITEMS.map((item, index) => (
            <details className="faq__item" key={item.question}>
              <summary className="faq__question">
                <span className="faq__number" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="faq__question-text">{item.question}</span>
                <span className="faq__toggle" aria-hidden="true" />
              </summary>
              <div className="faq__answer">
                <p>{item.answer}</p>
              </div>
            </details>
          ))}
        </div>

        <a className="faq__contact" href="#contact">
          STILL CURIOUS? CONTACT THE TEAM <strong aria-hidden="true">↗</strong>
        </a>
      </div>
    </section>
  );
}
