# One deployment per tested revision

SafeHer uses the Render service tracking GitHub main. Its expected root is
`SafeHer`, the runtime is Docker and the native trigger is `checksPass`.
Keep the optional Actions deploy job disabled when using native deployment.
A successful workflow with that job skipped proves CI passed. It gives no
evidence of a deploy request or of a GitHub App fault.

## Before and after merging

1. Pass the web branch checks. Compare the full GitHub SHA to main again
   before merging. Keep the previously verified live Render deploy ID and SHA.
2. Check the push workflows for that exact main revision. Review individual
   jobs for skips, failures and checks still in progress. Check the live
   service settings against the Blueprint, including branch and build filters.
3. Inspect Render Events and Deploys for a matching revision. Let a pending
   build finish. If a newer revision has landed, stop and review it.
4. If no build appears after CI settles, check the GitHub App's repository
   access, Render's connected account and the linked repo. Check delivery and
   commit statuses where available. Missing events alone do not identify the cause.
5. For recovery, verify main still matches the tested SHA and check again for
   a queued, active or live deployment. If none exists for it, request the tested
   revision once from Render. Leave the GitHub deploy hook disabled. If the
   request times out, check Events before considering further action.
6. Match the final Render commit and `/api/ready` to GitHub, then run the two
   release checks in [Operations](OPERATIONS.md). Record whether the trigger
   was automatic or manual. A manual release leaves automation unverified.

## Changing the trigger

If native triggering remains unreliable, the service owner can reconnect the
GitHub installation and verify the next normal main push. Alternatively, follow
[the single Actions hook procedure](PRODUCTION.md#optional-github-deployment-path).
Disable the old trigger first. Keep the hook in the repository secret store.
Never paste its URL into an issue, log or chat.

## Rollback

For a failed release, select the previous verified compatible deployment on
Render. Check that its auth policy, database contract and required credentials
are still valid. Confirm the rollback SHA and readiness, then verify that
revoked links remain inactive in an isolated fixture. Record the automatic
deployment setting after rollback and reconcile main before resuming releases.
Application rollback cannot reverse database changes or recall messages.

## Checking a missed CI event

GitHub can report completed Actions checks with no legacy commit statuses.
Inspect the check runs for the exact SHA on the main push. [Render accepts
success, skipped and neutral results](https://render.com/docs/deploys).
An optional disabled hook should stay skipped in native mode. A successful
manual build proves that Render could read the revision. It cannot prove
that a push event or a checks-completed event reached the service.

Use a normal merge commit on main when testing the native integration.
Confirm that the merge tree equals the tested branch tree and that main has
not moved. This gives the main push its own SHA and distinguishes its check
runs from development runs. If Render shows no events, have the owner verify
the Render GitHub App's access to this repository, including read access to
checks and commit statuses, and the service's linked Git credential. Record
the push time, main SHA and completed workflow URLs for a support case.
Never enable a second trigger as a workaround.
