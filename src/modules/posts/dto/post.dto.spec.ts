import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { CreatePostDto } from './post.dto'

const ORG = '3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c'

async function errorFields(body: Record<string, unknown>): Promise<string[]> {
  const errors = await validate(plainToInstance(CreatePostDto, body))
  return errors.map((error) => error.property)
}

describe('CreatePostDto', () => {
  const base = { content: 'gm', visibility: 'public' }

  it('accepts a startup or investor author', async () => {
    expect(
      await errorFields({ ...base, authorType: 'startup', authorId: ORG }),
    ).toEqual([])
    expect(
      await errorFields({ ...base, authorType: 'investor', authorId: ORG }),
    ).toEqual([])
  })

  it('requires authorType and authorId', async () => {
    expect(await errorFields(base)).toEqual(
      expect.arrayContaining(['authorType', 'authorId']),
    )
  })

  it('rejects a personal account as author', async () => {
    expect(
      await errorFields({ ...base, authorType: 'user', authorId: ORG }),
    ).toEqual(['authorType'])
  })

  it('rejects a non-uuid authorId', async () => {
    expect(
      await errorFields({ ...base, authorType: 'startup', authorId: 'abc' }),
    ).toEqual(['authorId'])
  })
})
