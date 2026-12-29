import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'
import { FeedQueryDto } from './feed-query.dto'
import { ReactorDto, SetReactionDto } from './reaction.dto'

const ID = '11111111-1111-4111-8111-111111111111'

function invalidFields(
  dto: new () => object,
  input: Record<string, unknown>,
): string[] {
  return validateSync(plainToInstance(dto, input)).map((e) => e.property)
}

describe('SetReactionDto', () => {
  const valid = { type: 'back', reactorType: 'startup', reactorId: ID }

  it('accepts a reaction as an account', () => {
    expect(invalidFields(SetReactionDto, valid)).toEqual([])
  })

  it.each([
    ['type', 'like'],
    ['type', undefined],
    ['reactorType', 'organization'],
    ['reactorType', undefined],
    ['reactorId', 'not-a-uuid'],
    ['reactorId', undefined],
  ])('rejects %s = %s', (field, value) => {
    expect(invalidFields(SetReactionDto, { ...valid, [field]: value })).toEqual(
      [field],
    )
  })
})

describe('ReactorDto', () => {
  it('requires both fields', () => {
    expect(invalidFields(ReactorDto, {}).sort()).toEqual([
      'reactorId',
      'reactorType',
    ])
  })
})

describe('FeedQueryDto reactor', () => {
  it('accepts neither field or both', () => {
    expect(invalidFields(FeedQueryDto, {})).toEqual([])
    expect(
      invalidFields(FeedQueryDto, { reactorType: 'user', reactorId: ID }),
    ).toEqual([])
  })

  it('rejects one field without the other', () => {
    expect(invalidFields(FeedQueryDto, { reactorType: 'user' })).toEqual([
      'reactorId',
    ])
    expect(invalidFields(FeedQueryDto, { reactorId: ID })).toEqual([
      'reactorType',
    ])
  })
})
