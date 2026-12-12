import { EVENT_OVERVIEW } from "@/data/site";

export function EventOverview() {
  return (
    <section className="event-overview" aria-label="Event information">
      <div className="event-overview__grid">
        {EVENT_OVERVIEW.map((item) => (
          <article className="event-overview__card" key={item.index}>
            <p className="event-overview__index">{item.index}</p>
            <h2 className="event-overview__title">{item.title}</h2>
            <p className="event-overview__description">{item.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
