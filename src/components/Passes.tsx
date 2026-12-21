import { useEffect, useState } from "react";

import { PASSES, PASSES_TYPE } from "@/data/site";
import { Reveal } from "@/components/Reveal";
import { RegistrationModal } from "@/components/RegistrationModal";
import { SectionHead } from "@/components/SectionHead";
import { useAuth } from "@/context/auth";
import {
  clearRegistrationDraft,
  readRegistrationDraft,
  registrationDraftHasProgress,
} from "@/lib/registrationDraft";

export function Passes() {
  const { account } = useAuth();
  const [selectedPass, setSelectedPass] = useState<{
    eventTitle: string;
    passTitle: string;
  } | null>(() => {
    const draft = readRegistrationDraft();
    if (!draft || !account) return null;
    if (draft.accountId && draft.accountId !== account.id) return null;
    if (!registrationDraftHasProgress(draft)) return null;
    return { eventTitle: draft.eventTitle, passTitle: draft.passTitle };
  });

  useEffect(() => {
    if (!account) return;
    const draft = readRegistrationDraft();
    if (draft?.accountId && draft.accountId !== account.id) {
      clearRegistrationDraft();
    }
  }, [account]);

  return (
    <>
      <section id="passes" className="passes">
        <SectionHead
          index="05 / REGISTER"
          accent="orange"
          titleLines={["Choose your", "pass"]}
          aside="One badge. A festival-sized experience."
        />

        <div className="pass-groups">
          {PASSES.map((pass) => (
            <Reveal
              as="section"
              key={pass.id}
              id={`pass-${pass.id}`}
              className="pass-group"
            >
              <div className="pass-group__heading">
                <small>{pass.kind}</small>
                <p>{pass.description}</p>
              </div>

              <div className="pass-grid" aria-label={`${pass.title} passes`}>
                {PASSES_TYPE.map((passType, index) => (
                  <Reveal as="article" key={passType.title} className="pass">
                    <div className="pass__topline">
                      <small>{passType.kind}</small>
                      <span>NO. 0{index + 1}</span>
                    </div>

                    <div className="pass__details">
                      <h3>{passType.title}</h3>
                      <p>FOR {passType.title} MEMBER</p>
                      <div className="pass__meta">
                        <span><span aria-hidden="true">⌖</span> MEC, KOCHI</span>
                        <span>
                          <span aria-hidden="true">◷</span> {pass.date}
                        </span>
                      </div>
                    </div>

                    <div className="pass__footer">
                      <span className="pass__stub-label">OMEGA 2.0</span>
                      <span className="price">
                        <small>₹</small>
                        {passType.price}
                      </span>
                      <button
                        className="pass__buy"
                        type="button"
                        onClick={() =>
                          setSelectedPass({
                            eventTitle: pass.title,
                            passTitle: passType.title,
                          })
                        }
                        aria-label={`Buy ${passType.title} pass for ${pass.title}`}
                      >
                        BUY ↗
                      </button>
                    </div>
                  </Reveal>
                ))}
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {selectedPass && (
        <RegistrationModal
          eventTitle={selectedPass.eventTitle}
          passTitle={selectedPass.passTitle}
          onClose={() => setSelectedPass(null)}
        />
      )}
    </>
  );
}
