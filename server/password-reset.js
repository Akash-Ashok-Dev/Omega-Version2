const DEFAULT_PASSWORD_RESET_OTPS = Object.freeze([
  "493817",
  "496659",
  "595440",
  "602593",
  "717775",
  "787458",
  "847072",
  "857547",
  "870863",
  "935529",
]);

const configuredOtps = (process.env.PASSWORD_RESET_OTPS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter((value) => /^\d{6}$/.test(value));

export const PASSWORD_RESET_OTPS = Object.freeze(
  configuredOtps.length > 0
    ? [...new Set(configuredOtps)]
    : [...DEFAULT_PASSWORD_RESET_OTPS],
);
