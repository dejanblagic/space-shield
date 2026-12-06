import React from 'react';
import { SECTION_BLURB, SECTION_TITLE } from './styles';

/** Section heading + optional blurb (matches Sun / CME block above image grids). */
export default function SectionLeadIn({ title, blurb, className = '', ...rest }) {
  return (
    <div className={className} {...rest}>
      <h3 className={SECTION_TITLE}>{title}</h3>
      {blurb ? <p className={SECTION_BLURB}>{blurb}</p> : null}
    </div>
  );
}