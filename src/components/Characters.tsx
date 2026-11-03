export function Characters() {
    return (
        <div
            style={{
                maxWidth: 800,
                margin: "0 auto",
                padding: "32px 24px",
                color: "#e8e8f0",
                fontFamily: "'Segoe UI', system-ui, sans-serif",
                lineHeight: 1.7,
            }}
        >
            <h1
                style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: 28,
                    marginBottom: 24,
                    color: "#e8e8f0",
                }}
            >
                Characters
            </h1>

            <Section title="Character Creation">
                <ul>
                    <li>
                        All characters start at <strong>level 1</strong>.
                    </li>
                    <li>
                        <strong>Ability scores:</strong>
                        <ol>
                            <li>
                                Roll <strong>4d6, drop the lowest die</strong>. Do this 3 times.
                            </li>
                            <li>
                                For each roll, add a second score equal to <strong>22 &minus; that roll</strong>. You now have 6 scores.
                            </li>
                            <li>Assign the 6 scores to STR, DEX, CON, INT, WIS, and CHA however you like.</li>
                        </ol>
                        <em>Example:</em> rolls of 15, 12, 9 give 7, 10, 13. Your six scores are 15, 13, 12, 10, 9, 7.
                    </li>
                    <li>
                        Use <strong>standard equipment</strong> from your class and background, plus <strong>10 gold</strong> starting money.
                    </li>
                    <li>
                        <strong>Official content only</strong> for all mechanical choices — races, classes, subclasses, spells, feats, and items must come from
                        published D&amp;D 5e sourcebooks (PHB, XGtE, TCoE, etc.).
                    </li>
                    <li>
                        You are free to <strong>reflavor</strong> anything you like. Rename spells, reskin your weapon's appearance, give your race a custom
                        origin story — as long as the <strong>mechanics stay unchanged</strong>, the flavor is yours.
                    </li>
                    <li>
                        <strong>Flavor caveat — no gunpowder.</strong> The setting is pre-gunpowder, so firearms, cannons, and the like don't exist in-world.
                        If you'd otherwise pick up a Musket or Pistol from a sourcebook, reflavor it as a crossbow, sling, blowgun, or other thrown/drawn weapon
                        of equivalent stats.
                    </li>
                </ul>
            </Section>

            <Section title="Leveling Up">
                <p>
                    This campaign uses <strong>standard 5e XP thresholds</strong> for leveling. XP is earned from completing quests and encounters.
                </p>
            </Section>

            <Section title="Downtime">
                <p>
                    Between sessions, your character can spend each day doing <strong>one</strong> of the following:
                </p>
                <ul>
                    <li>
                        <strong>Train</strong> — gain proficiency in a tool or language.
                        <ul>
                            <li>
                                <strong>With a trainer:</strong> 30 days, <strong>1 gp per day</strong>.
                            </li>
                            <li>
                                <strong>Self-taught:</strong> 60 days, free, but you need the materials.
                            </li>
                            <li>Days don't have to be in a row.</li>
                        </ul>
                    </li>
                    <li>
                        <strong>Shop</strong> — buy gear from <strong>Guild &rarr; Shop</strong>. Prices vary by item.
                    </li>
                </ul>
            </Section>

            <Section title="Death and Replacements">
                <ul>
                    <li>
                        The <strong>Holdfast</strong> (the home town) can cast <strong>Revivify</strong> on a body that is still in condition to be revived.
                    </li>
                    <li>
                        Replacement PCs start at <strong>level 1</strong> by default. This may change later.
                    </li>
                    <li>
                        <strong>Entering play:</strong> your new character shows up at the Holdfast looking for work. It's a refugee town, so nobody
                        asks questions.
                    </li>
                </ul>
            </Section>
        </div>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div style={{ marginBottom: 32 }}>
            <h2
                style={{
                    fontFamily: "'Cinzel', serif",
                    fontSize: 20,
                    color: "#4ade80",
                    marginBottom: 12,
                }}
            >
                {title}
            </h2>
            {children}
        </div>
    );
}

