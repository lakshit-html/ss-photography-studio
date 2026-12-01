import prisma from '@/lib/prisma';

export class EventNotFoundError extends Error {
  public readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'EventNotFoundError';
  }
}

/**
 * Resolves a target event strictly within the authenticated studioId.
 * Never silently falls back to another event when an explicit eventId is provided,
 * and never crosses studio tenant boundaries.
 */
export async function resolveTargetEvent(
  eventId?: string | null,
  studioId = 'studio_default'
) {
  if (eventId && eventId.trim()) {
    const cleanId = eventId.trim();
    const explicit = await prisma.event.findFirst({
      where: {
        studioId,
        OR: [{ id: cleanId }, { slug: cleanId }],
      },
    });
    if (!explicit) {
      throw new EventNotFoundError(`Event "${cleanId}" not found for this studio.`);
    }
    return explicit;
  }

  const latestActive = await prisma.event.findFirst({
    where: { studioId, status: 'ACTIVE' },
    orderBy: { eventDate: 'desc' },
  });
  if (latestActive) return latestActive;

  const anyStudioEvent = await prisma.event.findFirst({
    where: { studioId },
    orderBy: { eventDate: 'desc' },
  });
  if (anyStudioEvent) return anyStudioEvent;

  throw new EventNotFoundError('No wedding events found in this studio. Create an event first.');
}
