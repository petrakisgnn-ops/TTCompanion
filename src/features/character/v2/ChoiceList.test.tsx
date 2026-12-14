import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { derive } from '../../../domain/engine';
import { buildFixtureContent, ID } from '../../../domain/engine/__fixtures__/content';
import { GOLDENS } from '../../../domain/engine/__fixtures__/goldenBuilds';
import { ChoiceList } from './ChoiceList';

const content = buildFixtureContent();
const fresh = () => derive({ ...GOLDENS[0].build, decisions: {} }, content);
const card = (prompt: string) => screen.getByText(prompt).closest('section')!;

describe('ChoiceList', () => {
  it('renders every open choice with how many picks are left', () => {
    render(<ChoiceList choices={fresh().choices} content={content} onDecide={() => {}} />);
    expect(within(card('Choose 2 skills')).getByText('2 left')).toBeTruthy();
    expect(within(card('Choose a Fighting Style feat')).getByText('1 left')).toBeTruthy();
  });

  it('a tap adds a pick; a single-pick choice replaces it', () => {
    const onDecide = vi.fn();
    const { rerender } = render(<ChoiceList choices={fresh().choices} content={content} onDecide={onDecide} />);
    fireEvent.click(within(card('Choose 2 skills')).getByRole('button', { name: 'Perception' }));
    expect(onDecide).toHaveBeenLastCalledWith(ID.fighterSkills, ['Perception']);

    const decided = derive({ ...GOLDENS[0].build, decisions: { [ID.fighterStyle]: [ID.feat.defense] } }, content);
    rerender(<ChoiceList choices={decided.choices} content={content} onDecide={onDecide} />);
    fireEvent.click(within(card('Choose a Fighting Style feat')).getByRole('button', { name: 'Archery' }));
    expect(onDecide).toHaveBeenLastCalledWith(ID.fighterStyle, [ID.feat.archery]);
  });

  it('duplicates: tapping the same ability adds another pick; at its limit a tap clears it', () => {
    const onDecide = vi.fn();
    const withOne = derive({ ...GOLDENS[0].build, decisions: { [ID.soldierAsi]: ['str'] } }, content);
    const { rerender } = render(<ChoiceList choices={withOne.choices} content={content} onDecide={onDecide} />);
    fireEvent.click(within(card('Increase ability scores (+2/+1 or +1/+1/+1)')).getByRole('button', { name: 'STR' }));
    expect(onDecide).toHaveBeenLastCalledWith(ID.soldierAsi, ['str', 'str']);

    const withTwo = derive({ ...GOLDENS[0].build, decisions: { [ID.soldierAsi]: ['str', 'str'] } }, content);
    rerender(<ChoiceList choices={withTwo.choices} content={content} onDecide={onDecide} />);
    fireEvent.click(within(card('Increase ability scores (+2/+1 or +1/+1/+1)')).getByRole('button', { name: 'STR ×2' }));
    expect(onDecide).toHaveBeenLastCalledWith(ID.soldierAsi, []);
  });

  it('finished choices collapse to their picks and expand on "Change"', () => {
    render(<ChoiceList choices={derive(GOLDENS[0].build, content).choices} content={content} onDecide={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Archery' })).toBeNull();
    const row = screen.getByText(/Choose a Fighting Style feat/).closest('section')!;
    expect(within(row).getByText(/Defense/)).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'Change' }));
    expect(screen.getByRole('button', { name: 'Archery' })).toBeTruthy();
  });

  it('onlyOpen hides finished choices', () => {
    render(<ChoiceList choices={derive(GOLDENS[0].build, content).choices} content={content} onDecide={() => {}} onlyOpen emptyText="All done" />);
    expect(screen.getByText('All done')).toBeTruthy();
  });
});
