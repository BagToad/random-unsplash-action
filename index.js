import { createApi } from 'unsplash-js';
import fs from 'fs';
import * as core from '@actions/core';
import * as exec from '@actions/exec';
import * as github from '@actions/github';

async function run() {
    // Get the owner and repo from the context
    const { owner, repo } = github.context.repo;

    // Get the inputs from the workflow file
    const UNSPLASHTOKEN = core.getInput('unsplash_token');
    const GITHUBTOKEN = core.getInput('github_token');
    const TEMPLATE = core.getInput('template');
    const ORIENTATION = core.getInput('orientation');
    const QUERY = core.getInput('query');
    const CONTENTFILTER = core.getInput('content_filter');
    const COLLECTIONS = core.getInput('collections');
    const TOPICS = core.getInput('topics');

    // Initialize Unsplash API
    const unsplash = createApi({
        accessKey: UNSPLASHTOKEN,
    });

    let templateFile;
    try {
        templateFile = fs.readFileSync(TEMPLATE, 'utf8');
    } catch (err) {
        core.setFailed(err instanceof Error ? err.message : String(err));
        return;
    }

    // Get random image from Unsplash
    const { data: photo, error } = await unsplash.GET('/photos/random', {
        params: {
            query: {
                collections: COLLECTIONS ? COLLECTIONS.split(',').map(s => s.trim()).filter(Boolean) : undefined,
                topics: TOPICS ? TOPICS.split(',').map(s => s.trim()).filter(Boolean) : undefined,
                content_filter: CONTENTFILTER || undefined,
                orientation: ORIENTATION || undefined,
                query: QUERY || undefined,
            },
        },
    });

    if (error || !photo || Array.isArray(photo)) {
        const errMsg = error?.errors?.join(', ') || 'Failed to retrieve random photo from Unsplash';
        core.setFailed(errMsg);
        return;
    }

    core.debug(JSON.stringify(photo));

    // Get data from response
    const URL = photo.urls.regular;
    const HTMLURL = photo.links.html;
    const DESC = photo.description || '';
    const ALTDESC = photo.alt_description || '';

    // Social data
    const NAME = photo.user?.name || 'Unknown';
    const social = photo.user?.social || {};
    const PORTFOLIOURL = social.portfolio_url;
    const INSTAGRAM = social.instagram_username
        ? `[Instagram](https://instagram.com/${social.instagram_username})`
        : '';

    const PORTFOLIO = social.portfolio_url
        ? `[portfolio](${social.portfolio_url})`
        : '';

    const TWITTER = social.twitter_username
        ? `[Twitter](https://twitter.com/${social.twitter_username})`
        : '';

    const PAYPAL = social.paypal_email
        ? `[Paypal](mailto:${social.paypal_email})`
        : '';
    const SOCIALS = [INSTAGRAM, PORTFOLIO, TWITTER, PAYPAL].filter(Boolean);

    // Construct a string that looks like this: "instagram / portfolio / twitter"
    const SOCIALSSTRING = SOCIALS.join(' / ');

    // Camera/EXIF data
    const exif = photo.exif || {};
    const MODEL = exif.model;
    const EXPOSURETIME = exif.exposure_time;
    const APERTURE = exif.aperture;
    const FOCALLENGTH = exif.focal_length;
    const ISO = exif.iso;

    // Location data
    const location = photo.location || {};
    const position = location.position || {};
    const LOCATION = location.name || 'Unknown';
    const COUNTRY = location.country;
    const LATITUDE = position.latitude;
    const LONGITUDE = position.longitude;
    const GOOGLEMAPS = LATITUDE && LONGITUDE ? `[Google Maps](https://www.google.com/maps/search/?api=1&query=${LATITUDE},${LONGITUDE})` : '';
    const GOOGLEMAPSSTREETVIEW = LATITUDE && LONGITUDE ? `[Google Maps street view](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${LATITUDE},${LONGITUDE})` : '';

    // Replace variables in template
    const result = templateFile
        .replace(/{{ unsplash-raw-url }}/g, URL)
        .replace(/{{ unsplash-page-url }}/g, HTMLURL)
        .replace(/{{ unsplash-description }}/g, DESC)
        .replace(/{{ unsplash-alt-description }}/g, ALTDESC)
        .replace(/{{ unsplash-name }}/g, NAME)
        .replace(/{{ model }}/g, MODEL)
        .replace(/{{ exposure-time }}/g, EXPOSURETIME)
        .replace(/{{ aperture }}/g, APERTURE)
        .replace(/{{ focal-length }}/g, FOCALLENGTH)
        .replace(/{{ iso }}/g, ISO)
        .replace(/{{ location }}/g, LOCATION)
        .replace(/{{ country }}/g, COUNTRY)
        .replace(/{{ latitude }}/g, LATITUDE)
        .replace(/{{ longitude }}/g, LONGITUDE)
        .replace(/{{ unsplash-portfolio-url }}/g, PORTFOLIOURL)
        .replace(/{{ socials }}/g, SOCIALSSTRING)
        .replace(/{{ google-maps }}/g, GOOGLEMAPS)
        .replace(/{{ google-maps-street-view }}/g, GOOGLEMAPSSTREETVIEW);

    // Write processed template to README.md
    fs.writeFileSync('README.md', result);

    // Push to GitHub
    await exec.exec('git', ['config', '--global', 'user.email', 'actions@github.com']);
    await exec.exec('git', ['config', '--global', 'user.name', 'GitHub Action']);
    await exec.exec('git', ['add', 'README.md']);
    await exec.exec('git', ['commit', '-m', 'Update README.md with unsplash image data']);
    await exec.exec('git', ['push', `https://${GITHUBTOKEN}@github.com/${owner}/${repo}.git`]);
}

run().catch(error => {
    core.setFailed(error instanceof Error ? error.message : String(error));
});
