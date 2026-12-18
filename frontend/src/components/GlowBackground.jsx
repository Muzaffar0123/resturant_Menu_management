// Render fixed decorative glow effects only when the glow theme is enabled.
export default function GlowBackground() {
  return (
    <div className="glow-background" aria-hidden="true">
      <span className="glow-orb glow-orb-one" />
      <span className="glow-orb glow-orb-two" />
      <span className="glow-orb glow-orb-three" />
      <span className="glow-grid" />
    </div>
  )
}
