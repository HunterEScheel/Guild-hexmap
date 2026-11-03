export function About() {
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
                About This System
            </h1>

            <Section title="What is a West Marches Campaign?">
                <p>
                    Each session is a <strong>one-shot</strong>: the party leaves town, takes on one quest, and comes back by the end of the night. There is
                    no fixed group. Whoever signs up for a quest plays that session.
                </p>
                <ComparisonTable />
            </Section>

            <Section title="What is a Hex Crawl?">
                <p>
                    The world is a map of <strong>hexes</strong>. Each hex is one patch of terrain. What that means at the table:
                </p>
                <ul>
                    <li>
                        <strong>The map starts blank.</strong> Hexes are revealed as parties explore them.
                    </li>
                    <li>
                        <strong>Travel is risky.</strong> Every terrain type and danger tier has its own random encounters.
                    </li>
                    <li>
                        <strong>Supplies matter.</strong> Rations and rest run out. Knowing when to turn back is part of the game.
                    </li>
                    <li>
                        <strong>What you learn, everyone learns.</strong> Discoveries go on the shared map for all players.
                    </li>
                    <li>
                        <strong>You pick the route.</strong> Where you go next is your call, and the map is how you decide.
                    </li>
                </ul>
            </Section>

            <Section title="How to Join a Game">
                <ol>
                    <li>
                        Open <strong>Guild &rarr; Bounty Board</strong> or click a quest on the <strong>Map</strong>.
                    </li>
                    <li>
                        Click <strong>Join</strong> on a quest that interests you.
                    </li>
                    <li>Agree on a date with the others who joined.</li>
                    <li>Play. The map updates as hexes are explored and quests are completed.</li>
                </ol>
            </Section>

            <Section title="Homebrew Rules">
                <p>
                    Everything else follows standard 5.5e rules.
                </p>

                <h3 style={{ fontSize: 16, color: "#e8e8f0", marginTop: 20, marginBottom: 8 }}>
                    Natural 20s and 1s
                </h3>
                <ul>
                    <li>
                        <strong>Nat 20 on a check:</strong> +5 to the total (instead of auto-success).
                    </li>
                    <li>
                        <strong>Nat 1 on a check:</strong> &minus;5 to the total (instead of auto-fail).
                    </li>
                    <li>
                        <strong>Nat 20 on a saving throw:</strong> negates all effects.
                    </li>
                    <li>
                        <strong>Nat 1 on a saving throw:</strong> doubles all effects.
                    </li>
                </ul>

                <h3 style={{ fontSize: 16, color: "#e8e8f0", marginTop: 20, marginBottom: 8 }}>
                    Combat
                </h3>
                <ul>
                    <li>
                        <strong>Critical hits:</strong> any attack that beats AC by 10 or more is a critical hit.
                    </li>
                </ul>

                <h3 style={{ fontSize: 16, color: "#e8e8f0", marginTop: 20, marginBottom: 8 }}>
                    Simplified Tracking
                </h3>
                <ul>
                    <li>
                        <strong>Spell components:</strong> only tracking components for spells with a stated material cost.
                    </li>
                    <li>
                        <strong>Encumbrance:</strong> no need to strictly track until someone pushes the limits.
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

function ComparisonTable() {
    const rows = [
        ["Schedule", "Players organize sessions as needed", "Fixed weekly/biweekly game night"],
        ["Party", "Different players each session", "Same group every session"],
        ["Story", "Emergent from exploration", "DM-driven narrative arc"],
        ["World", "Shared by all players", "Experienced by one group"],
        ["Sessions", "Self-contained (start and end in town)", "Continuing from last cliffhanger"],
        ["Player count", "Large pool (10-30+)", "Small fixed group (3-6)"],
        ["Direction", "Players choose where to go", "DM guides the plot forward"],
    ];

    return (
        <div style={{ overflowX: "auto" }}>
            <table
                style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 13,
                }}
            >
                <thead>
                    <tr>
                        {["", "West Marches", "Traditional Campaign"].map((h) => (
                            <th
                                key={h}
                                style={{
                                    textAlign: "left",
                                    padding: "8px 12px",
                                    borderBottom: "2px solid #2e2e4a",
                                    color: "#9ca3af",
                                    fontWeight: 600,
                                    fontSize: 12,
                                    textTransform: "uppercase",
                                    letterSpacing: "0.5px",
                                }}
                            >
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([aspect, wm, trad]) => (
                        <tr key={aspect}>
                            <td
                                style={{
                                    padding: "8px 12px",
                                    borderBottom: "1px solid #1e1e36",
                                    color: "#e8e8f0",
                                    fontWeight: 600,
                                }}
                            >
                                {aspect}
                            </td>
                            <td
                                style={{
                                    padding: "8px 12px",
                                    borderBottom: "1px solid #1e1e36",
                                    color: "#d1d5db",
                                }}
                            >
                                {wm}
                            </td>
                            <td
                                style={{
                                    padding: "8px 12px",
                                    borderBottom: "1px solid #1e1e36",
                                    color: "#6b7280",
                                }}
                            >
                                {trad}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
