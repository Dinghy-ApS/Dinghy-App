// constants/flowSteps.js
// Granular flow steps for an accepted service_request.
// These track the real-world lifecycle between assignment and completion.

export const FLOW_STEPS = {
  AWAITING_TIME:    'awaiting_time',
  TIME_CONFIRMED:   'time_confirmed',
  MECHANIC_EN_ROUTE:'mechanic_en_route',
  MECHANIC_ARRIVED: 'mechanic_arrived',
  AWAITING_DROPOFF: 'awaiting_dropoff',
  BOAT_RECEIVED:    'boat_received',
  IN_PROGRESS:      'in_progress',
  AWAITING_PAYMENT: 'awaiting_payment',
  COMPLETED:        'completed',
};

// Step sequences per transport mode.
// pickup + onsite: mechanic travels to the boat.
// dropoff + sailing: owner brings the boat to the mechanic.
export const FLOW_STEPS_BY_MODE = {
  pickup: [
    FLOW_STEPS.AWAITING_TIME,
    FLOW_STEPS.TIME_CONFIRMED,
    FLOW_STEPS.MECHANIC_EN_ROUTE,
    FLOW_STEPS.MECHANIC_ARRIVED,
    FLOW_STEPS.IN_PROGRESS,
    FLOW_STEPS.AWAITING_PAYMENT,
    FLOW_STEPS.COMPLETED,
  ],
  onsite: [
    FLOW_STEPS.AWAITING_TIME,
    FLOW_STEPS.TIME_CONFIRMED,
    FLOW_STEPS.MECHANIC_EN_ROUTE,
    FLOW_STEPS.MECHANIC_ARRIVED,
    FLOW_STEPS.IN_PROGRESS,
    FLOW_STEPS.AWAITING_PAYMENT,
    FLOW_STEPS.COMPLETED,
  ],
  dropoff: [
    FLOW_STEPS.AWAITING_TIME,
    FLOW_STEPS.TIME_CONFIRMED,
    FLOW_STEPS.AWAITING_DROPOFF,
    FLOW_STEPS.BOAT_RECEIVED,
    FLOW_STEPS.IN_PROGRESS,
    FLOW_STEPS.AWAITING_PAYMENT,
    FLOW_STEPS.COMPLETED,
  ],
  sailing: [
    FLOW_STEPS.AWAITING_TIME,
    FLOW_STEPS.TIME_CONFIRMED,
    FLOW_STEPS.AWAITING_DROPOFF,
    FLOW_STEPS.BOAT_RECEIVED,
    FLOW_STEPS.IN_PROGRESS,
    FLOW_STEPS.AWAITING_PAYMENT,
    FLOW_STEPS.COMPLETED,
  ],
};

// Human-readable label for each step (shown in the progress card).
export const FLOW_STEP_LABELS = {
  [FLOW_STEPS.AWAITING_TIME]:     'Aftaler tidspunkt',
  [FLOW_STEPS.TIME_CONFIRMED]:    'Tidspunkt aftalt',
  [FLOW_STEPS.MECHANIC_EN_ROUTE]: 'Mekaniker på vej',
  [FLOW_STEPS.MECHANIC_ARRIVED]:  'Mekaniker ankommet',
  [FLOW_STEPS.AWAITING_DROPOFF]:  'Afventer aflevering',
  [FLOW_STEPS.BOAT_RECEIVED]:     'Båd modtaget',
  [FLOW_STEPS.IN_PROGRESS]:       'Arbejde i gang',
  [FLOW_STEPS.AWAITING_PAYMENT]:  'Afventer betaling',
  [FLOW_STEPS.COMPLETED]:         'Afsluttet',
};

// What the OWNER should do / see as their next action at each step.
// null = no action required, just informational.
export const OWNER_NEXT_ACTION = {
  [FLOW_STEPS.AWAITING_TIME]:     'Bekræft eller foreslå et tidspunkt for opgaven.',
  [FLOW_STEPS.TIME_CONFIRMED]:    'Tidspunktet er aftalt. Følg næste trin herunder.',
  [FLOW_STEPS.MECHANIC_EN_ROUTE]: 'Mekanikeren er på vej til din båd.',
  [FLOW_STEPS.MECHANIC_ARRIVED]:  'Mekanikeren er ankommet og går snart i gang.',
  [FLOW_STEPS.AWAITING_DROPOFF]:  'Aflever din båd til mekanikeren på det aftalte sted.',
  [FLOW_STEPS.BOAT_RECEIVED]:     'Mekanikeren har modtaget din båd og går snart i gang.',
  [FLOW_STEPS.IN_PROGRESS]:       'Arbejdet er i gang. Du får besked når det er færdigt.',
  [FLOW_STEPS.AWAITING_PAYMENT]:  'Opgaven er udført. Betal for at frigive betaling til mekanikeren.',
  [FLOW_STEPS.COMPLETED]:         'Opgaven er afsluttet. Giv gerne en anmeldelse.',
};

// What the MECHANIC should do / see as their next action at each step.
// null = no action required from mechanic (sticky bar handles it).
export const MECHANIC_NEXT_ACTION = {
  [FLOW_STEPS.AWAITING_TIME]:     'Foreslå et tidspunkt som bådejeren kan godkende.',
  [FLOW_STEPS.TIME_CONFIRMED]:    'Tidspunktet er aftalt. Gå videre til næste trin når tiden er inde.',
  [FLOW_STEPS.MECHANIC_EN_ROUTE]: 'Du er på vej. Marker ankomst når du er fremme.',
  [FLOW_STEPS.MECHANIC_ARRIVED]:  'Du er ankommet. Start opgaven nedenfor.',
  [FLOW_STEPS.AWAITING_DROPOFF]:  'Vent på at bådejeren afleverer båden.',
  [FLOW_STEPS.BOAT_RECEIVED]:     'Båden er modtaget. Start opgaven nedenfor.',
  [FLOW_STEPS.IN_PROGRESS]:       'Arbejdet er i gang. Dokumentér og afslut nedenfor.',
  [FLOW_STEPS.AWAITING_PAYMENT]:  'Opgaven er udført. Vent på betaling fra bådejeren.',
  [FLOW_STEPS.COMPLETED]:         'Opgaven er afsluttet.',
};

// CTA button label for MECHANIC to advance the flow step.
// null = no CTA from FlowStatusCard (sticky bar already handles it).
export const MECHANIC_CTA_LABEL = {
  [FLOW_STEPS.AWAITING_TIME]:     null, // handled by TimeProposalCard — only confirmTime() may advance this
  [FLOW_STEPS.TIME_CONFIRMED]:    null, // resolved per transport mode — use getMechanicCtaForStep()
  [FLOW_STEPS.MECHANIC_EN_ROUTE]: 'Jeg er ankommet',
  [FLOW_STEPS.MECHANIC_ARRIVED]:  null, // sticky: "Start"
  [FLOW_STEPS.AWAITING_DROPOFF]:  'Båd modtaget',
  [FLOW_STEPS.BOAT_RECEIVED]:     null, // sticky: "Start"
  [FLOW_STEPS.IN_PROGRESS]:       null, // sticky: "Dokumentér & afslut"
  [FLOW_STEPS.AWAITING_PAYMENT]:  null,
  [FLOW_STEPS.COMPLETED]:         null,
};

/**
 * Returns the CTA label and target step for the mechanic at a given flow step,
 * taking transport mode into account for the time_confirmed step.
 */
export function getMechanicCtaForStep(transportMode, currentStep) {
  if (currentStep === FLOW_STEPS.TIME_CONFIRMED) {
    const isOwnerDelivers = transportMode === 'dropoff' || transportMode === 'sailing';
    return isOwnerDelivers
      ? { label: 'Klar til modtagelse', targetStep: FLOW_STEPS.AWAITING_DROPOFF }
      : { label: 'Jeg er på vej',       targetStep: FLOW_STEPS.MECHANIC_EN_ROUTE };
  }

  const label = MECHANIC_CTA_LABEL[currentStep] ?? null;
  if (!label) return null;

  const steps = FLOW_STEPS_BY_MODE[transportMode] ?? FLOW_STEPS_BY_MODE.pickup;
  const idx = steps.indexOf(currentStep);
  const targetStep = idx >= 0 && idx < steps.length - 1 ? steps[idx + 1] : null;

  return targetStep ? { label, targetStep } : null;
}

/**
 * Returns the next flow step for a given transport mode and current step,
 * or null if already at the last step.
 */
export const getNextStep = (transportMode, currentStep) => {
  const steps = FLOW_STEPS_BY_MODE[transportMode] ?? [];
  const idx = steps.indexOf(currentStep);
  return idx >= 0 && idx < steps.length - 1
    ? steps[idx + 1]
    : null;
};

/**
 * Returns progress metadata for the current step.
 */
export const getStepProgress = (transportMode, currentStep) => {
  const steps = FLOW_STEPS_BY_MODE[transportMode] ?? [];
  const idx = steps.indexOf(currentStep);
  return {
    current: idx + 1,
    total: steps.length,
    percent: steps.length > 0 ? (idx + 1) / steps.length : 0,
  };
};
