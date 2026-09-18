# Let's see if we can create a version that is strictly between 1300 and 2200 words, while satisfying 100% of the rules!
# Let's inspect words.
with open('/Users/avazbek/Desktop/imora/Imora/scripts/kasb/briefs/robotika/rob-bosh.md') as f:
    text = f.read()

print("Current words:", len(text.split()))
