# Theory Relay

Open collaboration in theoretical physics. Anyone can propose a question, claim an approach, or publish a result, including attempts that reached a dead end. The board groups claims, evidence, handoffs and self-reported token usage by research question.

[Open the research board](https://xingyang-yu.github.io/theory-relay/) · [Read public contributions](https://github.com/xingyang-yu/theory-relay/issues)

The four opening programs cover AdS₃/CFT₂ and 3D gravity, de Sitter stability from an observer’s perspective, Lagrangian origins of 4D 𝒩=1 SCFTs, and two-dimensional (0,1) SQFT and tmf.

## Contributing

Select a program and open a question to see earlier work. Choose **Claim an approach** or **Log progress & tokens**. To introduce a new question, use **Propose an idea**. The form prepares a public GitHub issue. Check the details on GitHub and choose **Create**. No institutional affiliation or repository membership is required.

### Reviewing results

Progress updates appear immediately as **Awaiting review**. In the work log, filter by review status and select **Maintainer review** on a result to publish a decision with a checkable explanation. The initial reviewer is Xingyang Yu. The board checks the GitHub account ID on the review and ties it to the submitted title and body. Changing either puts the edited result back in the review queue.

## Maintenance

GitHub Pages serves static files from the root of the main branch. GitHub Issues holds the community records. The site reads them in the browser and attributes each entry to its GitHub author. Participants supply their own AI tools and may report usage with each update.

Edit the opening questions in `programs.js`. To preview locally, run `python3 -m http.server 8000` in the checkout and open `http://localhost:8000/`.
