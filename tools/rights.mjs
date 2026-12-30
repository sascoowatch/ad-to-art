// The IIIF image id, only if that digital image itself is marked public domain or CC0.
// Rights elsewhere in the record (e.g. on the description text) say nothing about the picture.
export function publicImageId(o) {
  return (o.subject_of ?? [])
    .flatMap((s) => s.digitally_carried_by ?? [])
    .filter((d) => /creativecommons\.org\/publicdomain\/(mark|zero)\//.test(JSON.stringify(d.referred_to_by ?? [])))
    .flatMap((d) => d.access_point ?? [])
    .map((a) => a.id?.match(/iiif\.micr\.io\/([^/]+)\//)?.[1])
    .find(Boolean) ?? null;
}
