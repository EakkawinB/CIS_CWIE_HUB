export function SectionHeading({
  title,
  description,
  inverted = false,
}: {
  title: string
  description?: string
  /** Use on a bg-primary surface. */
  inverted?: boolean
}) {
  return (
    <div className="max-w-2xl">
      <h2 className="text-balance font-display text-3xl font-bold tracking-tight md:text-4xl">
        {title}
      </h2>
      {description ? (
        <p
          className={`mt-3 text-pretty leading-relaxed ${
            inverted ? 'text-primary-foreground/80' : 'text-muted-foreground'
          }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  )
}
