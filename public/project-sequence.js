function sequenceFromProject(project) {
  const identifier = String(project?.projectNo || project?.id || '');
  const match = identifier.match(/^P-(\d+)$/i);
  return Math.max(Number(project?.sequence) || 0, Number(match?.[1]) || 0);
}

export function nextProjectSequence(projects = []) {
  return projects.reduce((sequence, project) => Math.max(sequence, sequenceFromProject(project)), projects.length) + 1;
}

export function formatProjectId(sequence) {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error('Project sequence must be a positive whole number.');
  }
  return `P-${String(sequence).padStart(3, '0')}`;
}
