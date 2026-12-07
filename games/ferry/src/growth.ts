export function expCost(level: number, pet = false) {
    const n = level - 1;
    return pet ? 18 + 6 * n + Math.floor(n * n / 4) : 30 + 12 * n + Math.floor(n * n / 3);
}
export function progress(total: number, pet = false) {
    let level = 1, value = Math.max(0, total);
    const cap = pet ? 60 : 100;
    while (level < cap && value >= expCost(level, pet)) {
        value -= expCost(level, pet);
        level++;
    }
    const cost = expCost(level, pet);
    return { level, value: level === cap ? cost : value, cost, full: level === cap };
}
export function levelStart(level: number, pet = false) {
    let xp = 0;
    for (let k = 1; k < level; k++)
        xp += expCost(k, pet);
    return xp;
}
