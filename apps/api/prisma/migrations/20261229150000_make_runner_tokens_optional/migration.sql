-- New runners authenticate with API tokens. Existing runner tokens stay valid.
ALTER TABLE "runners" ALTER COLUMN "tokenHash" DROP NOT NULL,
ALTER COLUMN "tokenPrefix" DROP NOT NULL;
